# -*- coding: utf-8 -*-
"""Agent 统一调用客户端：请求封装、超时、重试与响应解析。"""

from __future__ import annotations

import json
import socket
import time
import urllib.error
import urllib.request

from .config import ConfigStore
from .errors import AgentError, AgentTimeoutError, AuthError, ConfigError, ProviderError, RateLimitError, UpstreamError
from .providers import get_adapter
from .schema import ChatResponse, validate_chat_request

# 上游响应体最大读取字节数
MAX_RESPONSE_BYTES = 4 * 1024 * 1024


class AgentClient:
    """标准化大模型调用客户端。"""

    def __init__(self, store: ConfigStore | None = None):
        self.store = store or ConfigStore()

    def chat(self, payload: dict, overrides: dict | None = None, environ: dict | None = None) -> dict:
        """发送一次对话请求并返回统一响应。

        参数:
            payload: 原始请求字典，需包含 messages
            overrides: 配置覆盖项，可包含 provider/model/timeout 等
            environ: 环境变量字典，测试时可注入
        返回:
            统一的响应字典
        异常:
            AgentError 及其子类
        """
        request = validate_chat_request(payload)

        merged = dict(overrides or {})
        if request.provider:
            merged["provider"] = request.provider
        if request.model:
            merged["model"] = request.model
        if request.timeout is not None:
            merged["timeout"] = request.timeout

        config = self.store.resolve(merged, environ=environ)
        if config.requires_key and not config.api_key:
            raise ConfigError(
                "%s 需要配置 API 密钥，可通过 AGENT_API_KEY 环境变量或 /api/agent/config 设置" % config.provider_name,
                {"provider": config.provider},
            )

        adapter = get_adapter(config.protocol)
        url, headers, body = adapter.build(config, request)

        started = time.perf_counter()
        attempt = 0
        while True:
            try:
                data = self._post(url, headers, body, config.timeout)
                break
            except AgentError as exc:
                if exc.retryable and attempt < config.max_retries:
                    # 指数退避，最多等待 4 秒
                    time.sleep(min(0.5 * (2 ** attempt), 4.0))
                    attempt += 1
                    continue
                raise

        latency_ms = int((time.perf_counter() - started) * 1000)
        response: ChatResponse = adapter.parse(config, data, latency_ms)
        return response.to_dict()

    def _post(self, url: str, headers: dict, body: bytes, timeout: float) -> dict:
        """执行 HTTP POST 并返回解析后的 JSON。"""
        request = urllib.request.Request(url, data=body, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                raw = response.read(MAX_RESPONSE_BYTES + 1)
        except urllib.error.HTTPError as exc:
            raw = exc.read(MAX_RESPONSE_BYTES + 1)
            raise self._map_http_error(exc.code, raw) from None
        except (socket.timeout, TimeoutError):
            raise AgentTimeoutError("请求大模型超时（%.1f 秒）" % timeout) from None
        except urllib.error.URLError as exc:
            reason = exc.reason
            if isinstance(reason, (socket.timeout, TimeoutError)):
                raise AgentTimeoutError("请求大模型超时（%.1f 秒）" % timeout) from None
            raise ProviderError("无法连接大模型服务：%s" % reason, retryable=True) from None
        except AgentError:
            raise
        except Exception as exc:
            raise ProviderError("请求大模型失败：%s" % exc) from None

        if len(raw) > MAX_RESPONSE_BYTES:
            raise UpstreamError("上游响应体超过 4MB 限制")

        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            snippet = raw[:200].decode("utf-8", "ignore")
            raise UpstreamError("无法解析上游响应为 JSON", {"body": snippet}) from None
        if not isinstance(data, dict):
            raise UpstreamError("上游响应根节点不是 JSON 对象")

        # 部分兼容服务会在 200 响应中返回 error 字段
        if data.get("error") and not data.get("choices") and not data.get("content"):
            raise UpstreamError(self._error_message(data) or "上游返回错误", {"raw": data})
        return data

    def _map_http_error(self, status: int, raw: bytes) -> AgentError:
        """把上游 HTTP 状态码映射为统一异常。"""
        message = ""
        try:
            data = json.loads(raw.decode("utf-8"))
            if isinstance(data, dict):
                message = self._error_message(data)
        except Exception:
            message = raw[:200].decode("utf-8", "ignore").strip()

        suffix = "：%s" % message if message else ""
        if status in (401, 403):
            return AuthError("API 密钥无效或无权访问（HTTP %d）%s" % (status, suffix), {"status": status})
        if status == 429:
            return RateLimitError("上游触发限流（HTTP 429）%s" % suffix, {"status": status})
        if status in (408, 504):
            return AgentTimeoutError("上游处理超时（HTTP %d）%s" % (status, suffix), {"status": status})
        if status >= 500:
            return UpstreamError(
                "上游服务异常（HTTP %d）%s" % (status, suffix), {"status": status}, retryable=True
            )
        return UpstreamError("上游拒绝请求（HTTP %d）%s" % (status, suffix), {"status": status})

    @staticmethod
    def _error_message(data: dict) -> str:
        """从多种错误响应结构中提取可读信息。"""
        error = data.get("error")
        if isinstance(error, dict):
            return str(error.get("message") or error.get("type") or "").strip()
        if isinstance(error, str):
            return error.strip()
        return str(data.get("message") or "").strip()
