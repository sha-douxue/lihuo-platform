# -*- coding: utf-8 -*-
"""大模型提供商协议适配器。

当前支持两类协议：
- openai: OpenAI Chat Completions 兼容协议（DeepSeek、Kimi、通义、GLM、Ollama 等）
- anthropic: Anthropic Messages 原生协议
"""

from __future__ import annotations

import json

from .config import AgentConfig
from .errors import ConfigError, UpstreamError, ValidationError
from .schema import ChatRequest, ChatResponse


class BaseProvider:
    """协议适配器基类。"""

    protocol = ""

    def build(self, config: AgentConfig, request: ChatRequest) -> tuple[str, dict, bytes]:
        """构造上游请求，返回 (url, headers, body)。"""
        raise NotImplementedError

    def parse(self, config: AgentConfig, data: dict, latency_ms: int) -> ChatResponse:
        """解析上游响应为统一结构。"""
        raise NotImplementedError

    @staticmethod
    def _usage(data: dict, prompt_key: str = "prompt_tokens", completion_key: str = "completion_tokens") -> dict:
        """把不同协议的 usage 字段统一为 prompt/completion/total。"""
        usage = data.get("usage")
        if not isinstance(usage, dict):
            return {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
        prompt = int(usage.get(prompt_key) or 0)
        completion = int(usage.get(completion_key) or 0)
        total = int(usage.get("total_tokens") or (prompt + completion))
        return {"prompt_tokens": prompt, "completion_tokens": completion, "total_tokens": total}


class OpenAICompatibleProvider(BaseProvider):
    """OpenAI Chat Completions 兼容协议适配器。"""

    protocol = "openai"

    def build(self, config: AgentConfig, request: ChatRequest) -> tuple[str, dict, bytes]:
        """构造 /chat/completions 请求。"""
        url = config.base_url.rstrip("/") + "/chat/completions"
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if config.api_key:
            headers["Authorization"] = "Bearer " + config.api_key

        body = {
            "model": config.model,
            "messages": [{"role": item.role, "content": item.content} for item in request.messages],
            "stream": False,
        }
        if request.temperature is not None:
            body["temperature"] = request.temperature
        if request.max_tokens is not None:
            body["max_tokens"] = request.max_tokens
        return url, headers, json.dumps(body, ensure_ascii=False).encode("utf-8")

    def parse(self, config: AgentConfig, data: dict, latency_ms: int) -> ChatResponse:
        """解析 choices[0].message.content。"""
        choices = data.get("choices")
        if not isinstance(choices, list) or not choices:
            raise UpstreamError("上游响应缺少 choices 字段", {"provider": config.provider})

        first = choices[0] if isinstance(choices[0], dict) else {}
        message = first.get("message") if isinstance(first.get("message"), dict) else {}
        content = message.get("content")

        if isinstance(content, list):
            content = "".join(
                part.get("text", "")
                for part in content
                if isinstance(part, dict) and part.get("type") in (None, "text")
            )
        if not isinstance(content, str) or not content.strip():
            raise UpstreamError(
                "上游响应缺少文本内容，可能是模型触发了工具调用或内容过滤",
                {"provider": config.provider, "finish_reason": first.get("finish_reason")},
            )

        return ChatResponse(
            id=str(data.get("id") or "chatcmpl-local"),
            provider=config.provider,
            model=str(data.get("model") or config.model),
            content=content,
            latency_ms=latency_ms,
            finish_reason=str(first.get("finish_reason") or ""),
            usage=self._usage(data),
        )


class AnthropicProvider(BaseProvider):
    """Anthropic Messages 协议适配器。"""

    protocol = "anthropic"

    def build(self, config: AgentConfig, request: ChatRequest) -> tuple[str, dict, bytes]:
        """构造 /messages 请求，system 消息需要提升为顶层字段。"""
        url = config.base_url.rstrip("/") + "/messages"
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "anthropic-version": "2023-06-01",
        }
        if config.api_key:
            headers["x-api-key"] = config.api_key

        system_parts = [item.content for item in request.messages if item.role == "system"]
        dialogue = [
            {"role": item.role, "content": item.content}
            for item in request.messages
            if item.role != "system"
        ]
        if not dialogue:
            raise ValidationError("Anthropic 协议至少需要一条 user 或 assistant 消息")

        body = {
            "model": config.model,
            "max_tokens": request.max_tokens or 1024,
            "messages": dialogue,
        }
        if system_parts:
            body["system"] = "\n\n".join(system_parts)
        if request.temperature is not None:
            body["temperature"] = request.temperature
        return url, headers, json.dumps(body, ensure_ascii=False).encode("utf-8")

    def parse(self, config: AgentConfig, data: dict, latency_ms: int) -> ChatResponse:
        """解析 content 文本块数组。"""
        blocks = data.get("content")
        if not isinstance(blocks, list):
            raise UpstreamError("上游响应缺少 content 字段", {"provider": config.provider})

        texts = [
            block.get("text", "")
            for block in blocks
            if isinstance(block, dict) and block.get("type") == "text" and block.get("text")
        ]
        content = "\n".join(texts).strip()
        if not content:
            raise UpstreamError("上游响应缺少文本内容", {"provider": config.provider})

        return ChatResponse(
            id=str(data.get("id") or "msg-local"),
            provider=config.provider,
            model=str(data.get("model") or config.model),
            content=content,
            latency_ms=latency_ms,
            finish_reason=str(data.get("stop_reason") or ""),
            usage=self._usage(data, "input_tokens", "output_tokens"),
        )


# 协议到适配器的映射
ADAPTERS: dict[str, BaseProvider] = {
    "openai": OpenAICompatibleProvider(),
    "anthropic": AnthropicProvider(),
}


def get_adapter(protocol: str) -> BaseProvider:
    """按协议名称获取适配器。"""
    adapter = ADAPTERS.get(protocol)
    if not adapter:
        raise ConfigError("不支持的协议：%s" % protocol, {"supported": sorted(ADAPTERS)})
    return adapter
