# -*- coding: utf-8 -*-
"""Agent 模块统一错误体系。

所有对外错误都带有稳定的 code 与 HTTP 状态码，便于前端或调用方按类型处理。
"""

from __future__ import annotations


class AgentError(Exception):
    """Agent 模块基础异常。

    参数:
        message: 面向调用方的中文错误说明
        details: 可选的补充信息，例如上游返回体、字段名等
        retryable: 是否允许客户端自动重试（仅内部重试逻辑使用）
        http_status: 映射到 HTTP 响应的状态码
        code: 稳定的机器可读错误码
    """

    code = "AGENT_ERROR"
    http_status = 500
    retryable = False

    def __init__(self, message: str, details: dict | None = None, retryable: bool | None = None):
        super().__init__(message)
        self.message = message
        self.details = details or {}
        if retryable is not None:
            self.retryable = retryable

    def to_dict(self) -> dict:
        """转换为统一的错误响应结构。"""
        payload = {"ok": False, "code": self.code, "message": self.message}
        if self.details:
            payload["details"] = self.details
        return payload


class ConfigError(AgentError):
    """配置缺失或不合法。"""

    code = "CONFIG_ERROR"
    http_status = 400


class ValidationError(AgentError):
    """请求参数校验失败。"""

    code = "VALIDATION_ERROR"
    http_status = 400


class ProviderError(AgentError):
    """提供商不可用或网络连接失败。"""

    code = "PROVIDER_ERROR"
    http_status = 502


class AuthError(AgentError):
    """API 密钥无效或无权限。"""

    code = "AUTH_ERROR"
    http_status = 401


class RateLimitError(AgentError):
    """触发上游限流。"""

    code = "RATE_LIMIT"
    http_status = 429
    retryable = True


class AgentTimeoutError(AgentError):
    """请求上游超时。"""

    code = "TIMEOUT"
    http_status = 504


class UpstreamError(AgentError):
    """上游返回异常状态或无法解析的响应。"""

    code = "UPSTREAM_ERROR"
    http_status = 502
