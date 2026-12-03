# -*- coding: utf-8 -*-
"""Agent 配置管理：提供商预设、密钥解析、配置持久化与脱敏。"""

from __future__ import annotations

import json
import os
import threading
from dataclasses import dataclass
from pathlib import Path

from .errors import ConfigError

DEFAULT_CONFIG_PATH = Path(__file__).with_name("config.json")


def default_config_path() -> Path:
    """返回默认配置文件路径：独立版通过 LIHUO_CONFIG_PATH 指向可写数据目录。"""
    env_path = os.environ.get("LIHUO_CONFIG_PATH")
    if env_path:
        return Path(env_path).expanduser()
    return DEFAULT_CONFIG_PATH
DEFAULT_PROVIDER = "deepseek"
DEFAULT_TIMEOUT = 60.0
DEFAULT_MAX_RETRIES = 1
MAX_TIMEOUT = 300.0
MIN_TIMEOUT = 1.0
MAX_RETRIES = 5

_LOCK = threading.Lock()


@dataclass(frozen=True)
class ProviderPreset:
    """大模型提供商预设信息。"""

    id: str
    name: str
    protocol: str
    base_url: str
    default_model: str
    requires_key: bool = True
    env_key: str = ""
    description: str = ""

    def to_dict(self) -> dict:
        """转换为对外展示的字典。"""
        return {
            "id": self.id,
            "name": self.name,
            "protocol": self.protocol,
            "base_url": self.base_url,
            "default_model": self.default_model,
            "requires_key": self.requires_key,
            "env_key": self.env_key,
            "description": self.description,
        }


# 内置提供商预设，均使用各厂商公开的 OpenAI 兼容接口或原生协议
PROVIDER_PRESETS: dict[str, ProviderPreset] = {
    "deepseek": ProviderPreset(
        id="deepseek",
        name="DeepSeek",
        protocol="openai",
        base_url="https://api.deepseek.com/v1",
        default_model="deepseek-chat",
        env_key="DEEPSEEK_API_KEY",
        description="DeepSeek 官方 API，中文能力与性价比突出",
    ),
    "openai": ProviderPreset(
        id="openai",
        name="OpenAI",
        protocol="openai",
        base_url="https://api.openai.com/v1",
        default_model="gpt-4o-mini",
        env_key="OPENAI_API_KEY",
        description="OpenAI 官方 API",
    ),
    "moonshot": ProviderPreset(
        id="moonshot",
        name="Moonshot Kimi",
        protocol="openai",
        base_url="https://api.moonshot.cn/v1",
        default_model="moonshot-v1-8k",
        env_key="MOONSHOT_API_KEY",
        description="月之暗面 Kimi 开放平台",
    ),
    "qwen": ProviderPreset(
        id="qwen",
        name="通义千问 DashScope",
        protocol="openai",
        base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
        default_model="qwen-plus",
        env_key="DASHSCOPE_API_KEY",
        description="阿里云百炼 DashScope OpenAI 兼容接口",
    ),
    "zhipu": ProviderPreset(
        id="zhipu",
        name="智谱 GLM",
        protocol="openai",
        base_url="https://open.bigmodel.cn/api/paas/v4",
        default_model="glm-4-flash",
        env_key="ZHIPUAI_API_KEY",
        description="智谱 AI 开放平台 OpenAI 兼容接口",
    ),
    "siliconflow": ProviderPreset(
        id="siliconflow",
        name="硅基流动 SiliconFlow",
        protocol="openai",
        base_url="https://api.siliconflow.cn/v1",
        default_model="Qwen/Qwen2.5-7B-Instruct",
        env_key="SILICONFLOW_API_KEY",
        description="聚合多家开源模型的 OpenAI 兼容接口",
    ),
    "ollama": ProviderPreset(
        id="ollama",
        name="Ollama 本地模型",
        protocol="openai",
        base_url="http://127.0.0.1:11434/v1",
        default_model="llama3.1",
        requires_key=False,
        description="本机 Ollama 服务，无需 API 密钥",
    ),
    "anthropic": ProviderPreset(
        id="anthropic",
        name="Anthropic Claude",
        protocol="anthropic",
        base_url="https://api.anthropic.com/v1",
        default_model="claude-3-5-sonnet-latest",
        env_key="ANTHROPIC_API_KEY",
        description="Anthropic 原生 Messages 协议",
    ),
    "custom": ProviderPreset(
        id="custom",
        name="自定义 OpenAI 兼容服务",
        protocol="openai",
        base_url="",
        default_model="",
        requires_key=True,
        description="自建网关或第三方兼容服务，需要填写 base_url 与 model",
    ),
}


@dataclass
class AgentConfig:
    """解析后的最终配置。"""

    provider: str
    provider_name: str
    protocol: str
    api_key: str
    base_url: str
    model: str
    timeout: float
    max_retries: int
    requires_key: bool

    def masked_key(self) -> str:
        """返回脱敏后的 API 密钥。"""
        return mask_key(self.api_key)


def get_preset(provider_id: str) -> ProviderPreset:
    """按 ID 获取提供商预设，不存在时抛出配置错误。"""
    key = (provider_id or "").strip().lower()
    preset = PROVIDER_PRESETS.get(key)
    if not preset:
        raise ConfigError(
            "未知的大模型提供商：%s" % provider_id,
            {"provider": provider_id, "supported": sorted(PROVIDER_PRESETS)},
        )
    return preset


def list_presets() -> list[dict]:
    """返回全部提供商预设。"""
    return [preset.to_dict() for preset in PROVIDER_PRESETS.values()]


def mask_key(key: str) -> str:
    """对密钥进行脱敏，避免在接口中回传完整内容。"""
    if not key:
        return ""
    if len(key) <= 8:
        return "****"
    return key[:4] + "****" + key[-4:]


def _first_text(*values) -> str:
    """返回第一个非空字符串。"""
    for value in values:
        if isinstance(value, str) and value.strip():
            return value.strip()
    return ""


def _number(value, field_name: str, minimum: float, maximum: float, default: float) -> float:
    """解析并校验数值配置。"""
    if value is None or value == "":
        return default
    if isinstance(value, bool):
        raise ConfigError("%s 必须是数字" % field_name)
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ConfigError("%s 必须是数字" % field_name) from None
    if number < minimum or number > maximum:
        raise ConfigError("%s 必须在 %s 到 %s 之间" % (field_name, minimum, maximum))
    return number


def _integer(value, field_name: str, minimum: int, maximum: int, default: int) -> int:
    """解析并校验整数配置。"""
    if value is None or value == "":
        return default
    if isinstance(value, bool):
        raise ConfigError("%s 必须是整数" % field_name)
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ConfigError("%s 必须是整数" % field_name) from None
    if number < minimum or number > maximum:
        raise ConfigError("%s 必须在 %d 到 %d 之间" % (field_name, minimum, maximum))
    return number


class ConfigStore:
    """配置文件读写与多来源配置解析。"""

    def __init__(self, path: Path | str | None = None):
        """初始化配置存储，未显式传入路径时读取环境变量或默认路径。"""
        self.path = Path(path) if path else default_config_path()

    def load_raw(self) -> dict:
        """读取配置文件，不存在时返回空字典。"""
        if not self.path.is_file():
            return {}
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except Exception as exc:
            raise ConfigError("配置文件格式错误：%s" % exc, {"path": str(self.path)}) from exc
        if not isinstance(data, dict):
            raise ConfigError("配置文件根节点必须是对象", {"path": str(self.path)})
        return data

    def save_raw(self, data: dict) -> None:
        """原子写入配置文件，避免写入中断导致文件损坏。"""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temp = self.path.with_suffix(".json.tmp")
        temp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(temp, self.path)

    def resolve(self, overrides: dict | None = None, environ: dict | None = None) -> AgentConfig:
        """按优先级解析出最终配置。

        优先级：显式覆盖 > AGENT_* 环境变量 > 提供商专属密钥环境变量 > 配置文件 > 预设默认值。
        """
        overrides = overrides or {}
        env = os.environ if environ is None else environ
        raw = self.load_raw()

        provider_id = _first_text(
            overrides.get("provider"), env.get("AGENT_PROVIDER"), raw.get("provider"), DEFAULT_PROVIDER
        ).lower()
        preset = get_preset(provider_id)

        api_key = _first_text(
            overrides.get("api_key"),
            env.get("AGENT_API_KEY"),
            env.get(preset.env_key) if preset.env_key else "",
            raw.get("api_key"),
        )
        base_url = _first_text(
            overrides.get("base_url"), env.get("AGENT_BASE_URL"), raw.get("base_url"), preset.base_url
        )
        model = _first_text(
            overrides.get("model"), env.get("AGENT_MODEL"), raw.get("model"), preset.default_model
        )

        if not base_url:
            raise ConfigError("提供商 %s 缺少 base_url 配置" % preset.name)
        if not base_url.startswith(("http://", "https://")):
            raise ConfigError("base_url 必须以 http:// 或 https:// 开头", {"base_url": base_url})
        if not model:
            raise ConfigError("提供商 %s 缺少 model 配置" % preset.name)

        timeout_value = overrides.get("timeout")
        if timeout_value is None:
            timeout_value = env.get("AGENT_TIMEOUT")
        if timeout_value is None:
            timeout_value = raw.get("timeout")

        retries_value = overrides.get("max_retries")
        if retries_value is None:
            retries_value = env.get("AGENT_MAX_RETRIES")
        if retries_value is None:
            retries_value = raw.get("max_retries")

        return AgentConfig(
            provider=preset.id,
            provider_name=preset.name,
            protocol=preset.protocol,
            api_key=api_key,
            base_url=base_url.rstrip("/"),
            model=model,
            timeout=_number(timeout_value, "timeout", MIN_TIMEOUT, MAX_TIMEOUT, DEFAULT_TIMEOUT),
            max_retries=_integer(retries_value, "max_retries", 0, MAX_RETRIES, DEFAULT_MAX_RETRIES),
            requires_key=preset.requires_key,
        )

    def public_config(self, environ: dict | None = None) -> dict:
        """返回可安全对外展示的配置（密钥脱敏）。"""
        env = os.environ if environ is None else environ
        raw = self.load_raw()
        config = self.resolve(environ=env)

        source = "none"
        if not config.api_key:
            source = "none"
        else:
            preset = get_preset(config.provider)
            if _first_text(env.get("AGENT_API_KEY"), env.get(preset.env_key) if preset.env_key else ""):
                source = "env"
            elif raw.get("api_key"):
                source = "file"

        return {
            "provider": config.provider,
            "provider_name": config.provider_name,
            "protocol": config.protocol,
            "base_url": config.base_url,
            "model": config.model,
            "timeout": config.timeout,
            "max_retries": config.max_retries,
            "requires_key": config.requires_key,
            "has_api_key": bool(config.api_key),
            "api_key_masked": config.masked_key(),
            "api_key_source": source,
            "config_path": str(self.path),
        }

    def update(self, changes: dict, environ: dict | None = None) -> dict:
        """更新配置并返回脱敏后的最新配置。

        参数:
            changes: 允许 provider、api_key、base_url、model、timeout、max_retries
            environ: 用于解析最终配置的环境变量字典，测试时可注入
        """
        if not isinstance(changes, dict):
            raise ConfigError("配置内容必须是 JSON 对象")
        raw = self.load_raw()

        if "provider" in changes and changes["provider"] is not None:
            preset = get_preset(str(changes["provider"]))
            raw["provider"] = preset.id

        if "api_key" in changes and changes["api_key"] is not None:
            value = changes["api_key"]
            if not isinstance(value, str):
                raise ConfigError("api_key 必须是字符串")
            if "****" in value:
                # 前端回传的是脱敏值，保持原密钥不变
                pass
            elif len(value) > 500:
                raise ConfigError("api_key 长度不能超过 500 个字符")
            else:
                raw["api_key"] = value.strip()

        if "base_url" in changes and changes["base_url"] is not None:
            value = changes["base_url"]
            if not isinstance(value, str):
                raise ConfigError("base_url 必须是字符串")
            value = value.strip()
            if value and not value.startswith(("http://", "https://")):
                raise ConfigError("base_url 必须以 http:// 或 https:// 开头")
            raw["base_url"] = value.rstrip("/")

        if "model" in changes and changes["model"] is not None:
            value = changes["model"]
            if not isinstance(value, str):
                raise ConfigError("model 必须是字符串")
            if len(value.strip()) > 200:
                raise ConfigError("model 长度不能超过 200 个字符")
            raw["model"] = value.strip()

        if "timeout" in changes and changes["timeout"] is not None:
            raw["timeout"] = _number(changes["timeout"], "timeout", MIN_TIMEOUT, MAX_TIMEOUT, DEFAULT_TIMEOUT)

        if "max_retries" in changes and changes["max_retries"] is not None:
            raw["max_retries"] = _integer(
                changes["max_retries"], "max_retries", 0, MAX_RETRIES, DEFAULT_MAX_RETRIES
            )

        with _LOCK:
            self.save_raw(raw)
        return self.public_config(environ=environ)
