# -*- coding: utf-8 -*-
"""Agent 请求与响应的数据模型及参数校验。"""

from __future__ import annotations

from dataclasses import dataclass, field

from .errors import ValidationError

# 允许的消息角色
ALLOWED_ROLES = ("system", "user", "assistant")

# 单条消息最大字符数
MAX_CONTENT_LENGTH = 200_000
# 单次请求最大消息条数
MAX_MESSAGES = 100


@dataclass
class ChatMessage:
    """一条对话消息。"""

    role: str
    content: str


@dataclass
class ChatRequest:
    """标准化对话请求。"""

    messages: list[ChatMessage]
    temperature: float | None = None
    max_tokens: int | None = None
    provider: str | None = None
    model: str | None = None
    timeout: float | None = None


@dataclass
class ChatResponse:
    """标准化对话响应。"""

    id: str
    provider: str
    model: str
    content: str
    latency_ms: int
    finish_reason: str = ""
    role: str = "assistant"
    usage: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        """转换为可 JSON 序列化的字典。"""
        return {
            "id": self.id,
            "provider": self.provider,
            "model": self.model,
            "role": self.role,
            "content": self.content,
            "finish_reason": self.finish_reason,
            "usage": self.usage,
            "latency_ms": self.latency_ms,
        }


def _read_number(value, field_name: str, minimum: float, maximum: float, default=None):
    """读取并校验数值字段，拒绝布尔值和越界值。"""
    if value is None:
        return default
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValidationError("%s 必须是数字" % field_name, {"field": field_name})
    number = float(value)
    if number < minimum or number > maximum:
        raise ValidationError(
            "%s 必须在 %s 到 %s 之间" % (field_name, minimum, maximum),
            {"field": field_name, "value": value},
        )
    return number


def _read_optional_text(value, field_name: str, max_length: int = 200) -> str | None:
    """读取可选的字符串字段。"""
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValidationError("%s 必须是字符串" % field_name, {"field": field_name})
    text = value.strip()
    if not text:
        return None
    if len(text) > max_length:
        raise ValidationError(
            "%s 长度不能超过 %d 个字符" % (field_name, max_length),
            {"field": field_name},
        )
    return text


def validate_chat_request(payload: dict) -> ChatRequest:
    """校验并规范化对话请求。

    参数:
        payload: 原始请求字典，必须包含 messages 数组
    返回:
        ChatRequest 实例
    异常:
        ValidationError: 参数缺失或格式不合法
    """
    if not isinstance(payload, dict):
        raise ValidationError("请求体必须是 JSON 对象")

    raw_messages = payload.get("messages")
    if not isinstance(raw_messages, list) or not raw_messages:
        raise ValidationError("messages 必须是非空数组", {"field": "messages"})
    if len(raw_messages) > MAX_MESSAGES:
        raise ValidationError(
            "messages 最多支持 %d 条" % MAX_MESSAGES,
            {"field": "messages", "count": len(raw_messages)},
        )

    messages: list[ChatMessage] = []
    for index, item in enumerate(raw_messages):
        if not isinstance(item, dict):
            raise ValidationError("messages[%d] 必须是对象" % index)
        role = item.get("role")
        if role not in ALLOWED_ROLES:
            raise ValidationError(
                "messages[%d].role 必须是 %s 之一" % (index, "/".join(ALLOWED_ROLES)),
                {"field": "messages[%d].role" % index},
            )
        content = item.get("content")
        if not isinstance(content, str) or not content.strip():
            raise ValidationError(
                "messages[%d].content 必须是非空字符串" % index,
                {"field": "messages[%d].content" % index},
            )
        if len(content) > MAX_CONTENT_LENGTH:
            raise ValidationError(
                "messages[%d].content 超过 %d 字符上限" % (index, MAX_CONTENT_LENGTH),
                {"field": "messages[%d].content" % index},
            )
        messages.append(ChatMessage(role=role, content=content))

    if payload.get("stream") is True:
        raise ValidationError("当前版本暂不支持 stream 流式响应")

    temperature = _read_number(payload.get("temperature"), "temperature", 0, 2)
    raw_max_tokens = payload.get("max_tokens")
    max_tokens = None
    if raw_max_tokens is not None:
        if isinstance(raw_max_tokens, bool) or not isinstance(raw_max_tokens, int):
            raise ValidationError("max_tokens 必须是整数", {"field": "max_tokens"})
        if raw_max_tokens < 1 or raw_max_tokens > 32768:
            raise ValidationError("max_tokens 必须在 1 到 32768 之间", {"field": "max_tokens"})
        max_tokens = raw_max_tokens

    timeout = _read_number(payload.get("timeout"), "timeout", 1, 300)

    return ChatRequest(
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
        provider=_read_optional_text(payload.get("provider"), "provider", 40),
        model=_read_optional_text(payload.get("model"), "model", 200),
        timeout=timeout,
    )
