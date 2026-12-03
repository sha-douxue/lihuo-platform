# -*- coding: utf-8 -*-
"""Agent 模块单元测试。

使用本地 Mock HTTP 服务模拟 OpenAI / Anthropic 接口，覆盖配置解析、参数校验、
提供商切换、超时、重试与错误映射，不会发起真实的大模型请求。
"""

from __future__ import annotations

import json
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from agent import AgentClient, ConfigStore
from agent.config import mask_key
from agent.errors import (
    AgentTimeoutError,
    AuthError,
    ConfigError,
    RateLimitError,
    UpstreamError,
    ValidationError,
)
from agent.schema import validate_chat_request

MOCK_SERVER: ThreadingHTTPServer | None = None
BASE_URL = ""


class MockHandler(BaseHTTPRequestHandler):
    """模拟大模型上游接口。"""

    def log_message(self, fmt, *args):
        """关闭默认访问日志，保持测试输出整洁。"""
        return

    def _send_json(self, status: int, payload: dict):
        """发送 JSON 响应。"""
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _send_raw(self, status: int, raw: bytes):
        """发送原始字节响应。"""
        self.send_response(status)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self):
        """根据路径前缀返回不同模拟结果。"""
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {}
        self.server.requests.append({
            "path": self.path,
            "headers": dict(self.headers),
            "body": body,
        })

        scenario = self.path.strip("/").split("/")[0]
        model = body.get("model") or "mock-model"

        if scenario == "openai":
            if self.headers.get("Authorization") != "Bearer test-key":
                return self._send_json(401, {"error": {"message": "invalid api key"}})
            messages = body.get("messages") or []
            content = messages[-1].get("content", "") if messages else ""
            return self._send_json(200, {
                "id": "chatcmpl-test",
                "model": model,
                "choices": [{
                    "message": {"role": "assistant", "content": "echo:" + content},
                    "finish_reason": "stop",
                }],
                "usage": {"prompt_tokens": 11, "completion_tokens": 7, "total_tokens": 18},
            })

        if scenario == "anthropic":
            if self.headers.get("x-api-key") != "test-key":
                return self._send_json(401, {"error": {"message": "invalid x-api-key"}})
            messages = body.get("messages") or []
            content = messages[-1].get("content", "") if messages else ""
            return self._send_json(200, {
                "id": "msg-test",
                "model": model,
                "content": [{"type": "text", "text": "claude:" + content}],
                "stop_reason": "end_turn",
                "usage": {"input_tokens": 5, "output_tokens": 9},
            })

        if scenario == "public":
            messages = body.get("messages") or []
            content = messages[-1].get("content", "") if messages else ""
            return self._send_json(200, {
                "id": "chatcmpl-public",
                "model": model,
                "choices": [{"message": {"role": "assistant", "content": "echo:" + content}, "finish_reason": "stop"}],
                "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
            })

        if scenario == "retry":
            self.server.retry_count += 1
            if self.server.retry_count <= 1:
                return self._send_json(429, {"error": {"message": "rate limited"}})
            return self._send_json(200, {
                "id": "chatcmpl-retry",
                "model": model,
                "choices": [{"message": {"role": "assistant", "content": "ok"}, "finish_reason": "stop"}],
                "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
            })

        if scenario == "always429":
            return self._send_json(429, {"error": {"message": "too many requests"}})

        if scenario == "error":
            return self._send_json(500, {"error": {"message": "upstream boom"}})

        if scenario == "error200":
            return self._send_json(200, {"error": {"message": "quota exceeded"}})

        if scenario == "badjson":
            return self._send_raw(200, b"<html>not-json</html>")

        if scenario == "unauth":
            return self._send_json(401, {"error": {"message": "unauthorized"}})

        if scenario == "slow":
            time.sleep(2.0)
            return self._send_json(200, {
                "id": "chatcmpl-slow",
                "model": model,
                "choices": [{"message": {"role": "assistant", "content": "slow"}, "finish_reason": "stop"}],
                "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
            })

        return self._send_json(404, {"error": {"message": "unknown scenario"}})


def setUpModule():
    """启动 Mock 上游服务。"""
    global MOCK_SERVER, BASE_URL
    MOCK_SERVER = ThreadingHTTPServer(("127.0.0.1", 0), MockHandler)
    MOCK_SERVER.daemon_threads = True
    MOCK_SERVER.requests = []  # type: ignore[attr-defined]
    MOCK_SERVER.retry_count = 0  # type: ignore[attr-defined]
    threading.Thread(target=MOCK_SERVER.serve_forever, daemon=True).start()
    BASE_URL = "http://127.0.0.1:%d" % MOCK_SERVER.server_port


def tearDownModule():
    """关闭 Mock 上游服务。"""
    if MOCK_SERVER:
        MOCK_SERVER.shutdown()
        MOCK_SERVER.server_close()


def build_store(**overrides) -> ConfigStore:
    """创建一个使用临时配置文件的 ConfigStore。"""
    directory = tempfile.mkdtemp(prefix="ctf_agent_")
    store = ConfigStore(Path(directory) / "config.json")
    config = {
        "provider": "openai",
        "api_key": "test-key",
        "base_url": BASE_URL + "/openai",
        "model": "test-model",
        "timeout": 5,
        "max_retries": 0,
    }
    config.update(overrides)
    store.save_raw(config)
    return store


def last_request() -> dict:
    """返回 Mock 服务收到的最后一个请求。"""
    return MOCK_SERVER.requests[-1]  # type: ignore[attr-defined]


def header_value(request: dict, name: str) -> str | None:
    """以大小写不敏感的方式读取请求头。"""
    target = name.lower()
    for key, value in request["headers"].items():
        if key.lower() == target:
            return value
    return None


class ConfigTests(unittest.TestCase):
    """配置解析与持久化测试"""

    def setUp(self):
        self.store = build_store()

    def test_default_resolution(self):
        """空配置返回 DeepSeek 预设与默认参数"""
        empty = ConfigStore(Path(tempfile.mkdtemp()) / "empty.json")
        config = empty.resolve(environ={})
        self.assertEqual(config.provider, "deepseek")
        self.assertEqual(config.model, "deepseek-chat")
        self.assertEqual(config.timeout, 60.0)
        self.assertEqual(config.max_retries, 1)
        self.assertTrue(config.requires_key)

    def test_environment_override(self):
        """AGENT_* 环境变量优先生效"""
        config = self.store.resolve(
            environ={"AGENT_PROVIDER": "openai", "AGENT_API_KEY": "sk-env", "AGENT_TIMEOUT": "30"}
        )
        self.assertEqual(config.provider, "openai")
        self.assertEqual(config.api_key, "sk-env")
        self.assertEqual(config.timeout, 30.0)

    def test_provider_specific_env_key(self):
        """提供商专属环境变量可作为密钥来源"""
        empty = ConfigStore(Path(tempfile.mkdtemp()) / "empty.json")
        config = empty.resolve(environ={"DEEPSEEK_API_KEY": "sk-deepseek"})
        self.assertEqual(config.provider, "deepseek")
        self.assertEqual(config.api_key, "sk-deepseek")

    def test_explicit_override_priority(self):
        """显式覆盖优先于环境变量与配置文件"""
        config = self.store.resolve(
            {"api_key": "sk-override", "model": "override-model"},
            environ={"AGENT_API_KEY": "sk-env"},
        )
        self.assertEqual(config.api_key, "sk-override")
        self.assertEqual(config.model, "override-model")

    def test_update_and_mask(self):
        """更新配置后密钥脱敏且可正确回读"""
        data = self.store.update(
            {"provider": "openai", "api_key": "sk-1234567890abcdef", "timeout": 30, "max_retries": 2},
            environ={},
        )
        self.assertTrue(data["has_api_key"])
        self.assertEqual(data["api_key_masked"], "sk-1****cdef")
        self.assertNotEqual(data["api_key_masked"], "sk-1234567890abcdef")
        self.assertEqual(data["timeout"], 30.0)
        self.assertEqual(self.store.resolve(environ={}).api_key, "sk-1234567890abcdef")

    def test_update_keeps_key_when_masked(self):
        """回传脱敏密钥时保留原密钥"""
        self.store.update({"api_key": "sk-real-key-123456"}, environ={})
        self.store.update({"api_key": "sk-r****3456"}, environ={})
        self.assertEqual(self.store.resolve(environ={}).api_key, "sk-real-key-123456")

    def test_update_rejects_bad_values(self):
        """非法配置项被拒绝"""
        with self.assertRaises(ConfigError):
            self.store.update({"provider": "not-exists"}, environ={})
        with self.assertRaises(ConfigError):
            self.store.update({"timeout": 999}, environ={})
        with self.assertRaises(ConfigError):
            self.store.update({"base_url": "ftp://example.com"}, environ={})

    def test_invalid_config_file(self):
        """配置文件损坏时抛出配置错误"""
        bad = Path(tempfile.mkdtemp()) / "bad.json"
        bad.write_text("{not-json", encoding="utf-8")
        with self.assertRaises(ConfigError):
            ConfigStore(bad).load_raw()

    def test_mask_key(self):
        """密钥脱敏规则"""
        self.assertEqual(mask_key(""), "")
        self.assertEqual(mask_key("short"), "****")
        self.assertEqual(mask_key("sk-1234567890"), "sk-1****7890")


class ValidationTests(unittest.TestCase):
    """请求参数校验测试"""

    def test_valid_request(self):
        """合法请求可正确解析"""
        request = validate_chat_request({
            "messages": [{"role": "user", "content": "hello"}],
            "temperature": 0.5,
            "max_tokens": 128,
        })
        self.assertEqual(len(request.messages), 1)
        self.assertEqual(request.temperature, 0.5)
        self.assertEqual(request.max_tokens, 128)

    def test_missing_messages(self):
        """缺少 messages 时报错"""
        with self.assertRaises(ValidationError):
            validate_chat_request({})

    def test_empty_messages(self):
        """空 messages 数组报错"""
        with self.assertRaises(ValidationError):
            validate_chat_request({"messages": []})

    def test_invalid_role(self):
        """非法角色报错"""
        with self.assertRaises(ValidationError):
            validate_chat_request({"messages": [{"role": "tool", "content": "x"}]})

    def test_empty_content(self):
        """空消息内容报错"""
        with self.assertRaises(ValidationError):
            validate_chat_request({"messages": [{"role": "user", "content": "   "}]})

    def test_temperature_out_of_range(self):
        """temperature 越界报错"""
        with self.assertRaises(ValidationError):
            validate_chat_request({
                "messages": [{"role": "user", "content": "hi"}],
                "temperature": 3,
            })

    def test_max_tokens_out_of_range(self):
        """max_tokens 越界报错"""
        with self.assertRaises(ValidationError):
            validate_chat_request({
                "messages": [{"role": "user", "content": "hi"}],
                "max_tokens": 0,
            })

    def test_stream_not_supported(self):
        """stream=true 明确报错"""
        with self.assertRaises(ValidationError):
            validate_chat_request({
                "messages": [{"role": "user", "content": "hi"}],
                "stream": True,
            })


class ChatTests(unittest.TestCase):
    """统一调用与协议适配测试"""

    def setUp(self):
        self.store = build_store()
        self.client = AgentClient(self.store)
        MOCK_SERVER.requests.clear()  # type: ignore[attr-defined]

    def test_openai_chat_success(self):
        """OpenAI 兼容协议请求与响应解析正确"""
        result = self.client.chat(
            {
                "messages": [
                    {"role": "system", "content": "你是助手"},
                    {"role": "user", "content": "你好"},
                ],
                "temperature": 0.3,
                "max_tokens": 100,
            },
            environ={},
        )
        self.assertEqual(result["content"], "echo:你好")
        self.assertEqual(result["usage"]["total_tokens"], 18)
        self.assertEqual(result["finish_reason"], "stop")
        self.assertGreaterEqual(result["latency_ms"], 0)

        request = last_request()
        self.assertEqual(header_value(request, "Authorization"), "Bearer test-key")
        self.assertEqual(request["body"]["model"], "test-model")
        self.assertFalse(request["body"]["stream"])
        self.assertEqual(request["body"]["temperature"], 0.3)
        self.assertEqual(request["body"]["max_tokens"], 100)

    def test_anthropic_chat_success(self):
        """Anthropic 协议会提升 system 消息并解析文本块"""
        store = build_store(
            provider="anthropic",
            base_url=BASE_URL + "/anthropic",
            model="claude-test",
        )
        client = AgentClient(store)
        result = client.chat(
            {
                "messages": [
                    {"role": "system", "content": "系统提示"},
                    {"role": "user", "content": "问题"},
                ]
            },
            environ={},
        )
        self.assertEqual(result["content"], "claude:问题")
        self.assertEqual(result["usage"]["prompt_tokens"], 5)
        self.assertEqual(result["usage"]["completion_tokens"], 9)
        self.assertEqual(result["usage"]["total_tokens"], 14)

        request = last_request()
        self.assertEqual(header_value(request, "x-api-key"), "test-key")
        self.assertIsNotNone(header_value(request, "anthropic-version"))
        self.assertEqual(request["body"]["system"], "系统提示")
        self.assertEqual(len(request["body"]["messages"]), 1)
        self.assertEqual(request["body"]["messages"][0]["role"], "user")
        self.assertEqual(request["body"]["max_tokens"], 1024)

    def test_request_model_override(self):
        """单次请求可覆盖模型"""
        result = self.client.chat(
            {"messages": [{"role": "user", "content": "hi"}], "model": "override-model"},
            environ={},
        )
        self.assertEqual(result["content"], "echo:hi")
        self.assertEqual(last_request()["body"]["model"], "override-model")

    def test_auth_error(self):
        """401 映射为 AUTH_ERROR 且不重试"""
        store = build_store(base_url=BASE_URL + "/unauth", max_retries=3)
        client = AgentClient(store)
        with self.assertRaises(AuthError) as context:
            client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertEqual(context.exception.code, "AUTH_ERROR")
        self.assertEqual(context.exception.http_status, 401)
        self.assertEqual(len(MOCK_SERVER.requests), 1)  # type: ignore[attr-defined]

    def test_retry_then_success(self):
        """429 触发重试并最终成功"""
        MOCK_SERVER.retry_count = 0  # type: ignore[attr-defined]
        store = build_store(base_url=BASE_URL + "/retry", max_retries=2)
        client = AgentClient(store)
        result = client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertEqual(result["content"], "ok")
        self.assertEqual(MOCK_SERVER.retry_count, 2)  # type: ignore[attr-defined]

    def test_rate_limit_exhausted(self):
        """重试耗尽后抛出 RATE_LIMIT"""
        store = build_store(base_url=BASE_URL + "/always429", max_retries=0)
        client = AgentClient(store)
        with self.assertRaises(RateLimitError) as context:
            client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertEqual(context.exception.code, "RATE_LIMIT")

    def test_upstream_error(self):
        """5xx 映射为 UPSTREAM_ERROR"""
        store = build_store(base_url=BASE_URL + "/error", max_retries=0)
        client = AgentClient(store)
        with self.assertRaises(UpstreamError) as context:
            client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertEqual(context.exception.code, "UPSTREAM_ERROR")
        self.assertEqual(context.exception.http_status, 502)

    def test_invalid_json_response(self):
        """非 JSON 响应映射为 UPSTREAM_ERROR"""
        store = build_store(base_url=BASE_URL + "/badjson")
        client = AgentClient(store)
        with self.assertRaises(UpstreamError) as context:
            client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertIn("无法解析", context.exception.message)

    def test_error_field_in_200(self):
        """200 响应中的 error 字段也会被识别"""
        store = build_store(base_url=BASE_URL + "/error200")
        client = AgentClient(store)
        with self.assertRaises(UpstreamError) as context:
            client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertIn("quota", context.exception.message)

    def test_timeout(self):
        """上游超时映射为 TIMEOUT"""
        store = build_store(base_url=BASE_URL + "/slow", timeout=1, max_retries=0)
        client = AgentClient(store)
        with self.assertRaises(AgentTimeoutError) as context:
            client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertEqual(context.exception.code, "TIMEOUT")

    def test_missing_api_key(self):
        """需要密钥的提供商缺少密钥时拒绝请求"""
        store = build_store(provider="openai", api_key="")
        client = AgentClient(store)
        with self.assertRaises(ConfigError) as context:
            client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertIn("API 密钥", context.exception.message)

    def test_unknown_provider(self):
        """未知提供商返回 CONFIG_ERROR"""
        store = build_store(provider="not-exists")
        client = AgentClient(store)
        with self.assertRaises(ConfigError):
            client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})

    def test_ollama_without_key(self):
        """无需密钥的提供商可以正常发起请求"""
        store = build_store(provider="ollama", api_key="", base_url=BASE_URL + "/public")
        client = AgentClient(store)
        result = client.chat({"messages": [{"role": "user", "content": "hi"}]}, environ={})
        self.assertEqual(result["content"], "echo:hi")


if __name__ == "__main__":
    unittest.main(verbosity=2)
