# -*- coding: utf-8 -*-
"""大模型 Agent 接口模块。

对外暴露统一客户端、配置仓库与错误类型，便于在平台 API 或其他脚本中复用。
"""

from .client import AgentClient
from .config import AgentConfig, ConfigStore, list_presets
from .errors import (
    AgentError,
    AgentTimeoutError,
    AuthError,
    ConfigError,
    ProviderError,
    RateLimitError,
    UpstreamError,
    ValidationError,
)
from .schema import ChatMessage, ChatRequest, ChatResponse, validate_chat_request

__all__ = [
    "AgentClient",
    "AgentConfig",
    "ConfigStore",
    "list_presets",
    "AgentError",
    "AgentTimeoutError",
    "AuthError",
    "ConfigError",
    "ProviderError",
    "RateLimitError",
    "UpstreamError",
    "ValidationError",
    "ChatMessage",
    "ChatRequest",
    "ChatResponse",
    "validate_chat_request",
]
