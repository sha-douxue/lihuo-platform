# Agent 大模型接口模块

统一封装主流大模型服务的调用方式，供工具箱平台 API 与本地脚本复用。模块仅依赖 Python 标准库，无需安装任何第三方包。

## 1. 目录结构

```
platform/agent/
├── __init__.py      对外导出统一入口
├── client.py        统一调用客户端（超时、重试、响应解析）
├── config.py        提供商预设、配置解析、密钥脱敏与持久化
├── errors.py        统一错误体系
├── providers.py     协议适配器（OpenAI 兼容 / Anthropic）
├── schema.py        请求/响应数据模型与参数校验
├── config.json      本地配置（密钥为空时通过环境变量或接口注入）
└── README.md        本文档
```

## 2. 支持的提供商

| provider | 名称 | 协议 | 默认模型 | 密钥环境变量 |
|---|---|---|---|---|
| `deepseek` | DeepSeek | openai | `deepseek-chat` | `DEEPSEEK_API_KEY` |
| `openai` | OpenAI | openai | `gpt-4o-mini` | `OPENAI_API_KEY` |
| `moonshot` | Moonshot Kimi | openai | `moonshot-v1-8k` | `MOONSHOT_API_KEY` |
| `qwen` | 通义千问 DashScope | openai | `qwen-plus` | `DASHSCOPE_API_KEY` |
| `zhipu` | 智谱 GLM | openai | `glm-4-flash` | `ZHIPUAI_API_KEY` |
| `siliconflow` | 硅基流动 | openai | `Qwen/Qwen2.5-7B-Instruct` | `SILICONFLOW_API_KEY` |
| `ollama` | 本地 Ollama | openai | `llama3.1` | 无需密钥 |
| `anthropic` | Anthropic Claude | anthropic | `claude-3-5-sonnet-latest` | `ANTHROPIC_API_KEY` |
| `custom` | 自定义兼容服务 | openai | 自定义 | 自定义 |

`custom` 需要同时配置 `base_url` 与 `model`。

## 3. 配置说明

### 3.1 优先级

配置按以下顺序解析，前者覆盖后者：

1. 单次请求中的 `provider` / `model` / `timeout`
2. 通用环境变量：`AGENT_PROVIDER`、`AGENT_API_KEY`、`AGENT_BASE_URL`、`AGENT_MODEL`、`AGENT_TIMEOUT`、`AGENT_MAX_RETRIES`
3. 提供商专属密钥环境变量（见上表）
4. 平台配置接口写入的配置（`config.json`）
5. 提供商预设默认值

### 3.2 配置文件

`platform/agent/config.json`：

```json
{
  "provider": "deepseek",
  "api_key": "",
  "base_url": "",
  "model": "",
  "timeout": 60,
  "max_retries": 1
}
```

- `base_url` / `model` 留空时使用提供商预设值。
- `timeout` 取值范围 1–300 秒。
- `max_retries` 取值范围 0–5，仅对限流、5xx 和网络错误重试。

### 3.3 密钥安全

- 通过接口读取配置时，密钥始终脱敏为 `sk-1****abcd`，不会返回明文。
- 更新配置时，若传入的 `api_key` 含 `****`，视为占位符并保留原密钥。
- `config.json` 为本地明文文件，请勿将其提交到公开仓库或分享给他人。

## 4. HTTP API

所有接口均以 `http://127.0.0.1:8848` 为基准地址，请求与响应均为 UTF-8 JSON。

### 4.1 获取提供商列表

`GET /api/agent/providers`

响应示例：

```json
{
  "ok": true,
  "data": [
    {
      "id": "deepseek",
      "name": "DeepSeek",
      "protocol": "openai",
      "base_url": "https://api.deepseek.com/v1",
      "default_model": "deepseek-chat",
      "requires_key": true,
      "env_key": "DEEPSEEK_API_KEY",
      "description": "DeepSeek 官方 API，中文能力与性价比突出"
    }
  ]
}
```

### 4.2 读取当前配置

`GET /api/agent/config`

响应示例：

```json
{
  "ok": true,
  "data": {
    "provider": "deepseek",
    "provider_name": "DeepSeek",
    "protocol": "openai",
    "base_url": "https://api.deepseek.com/v1",
    "model": "deepseek-chat",
    "timeout": 60.0,
    "max_retries": 1,
    "requires_key": true,
    "has_api_key": true,
    "api_key_masked": "sk-1****abcd",
    "api_key_source": "env",
    "config_path": "E:\\CTF工具包\\platform\\agent\\config.json"
  }
}
```

`api_key_source` 可能为 `env`、`file`、`none`。

### 4.3 更新配置

`POST /api/agent/config`

请求字段（均可选，仅更新传入字段）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `provider` | string | 提供商 ID，如 `deepseek`、`openai`、`ollama` |
| `api_key` | string | API 密钥；传空字符串表示清除；含 `****` 时忽略 |
| `base_url` | string | 自定义接口地址，必须以 http(s):// 开头；留空使用预设 |
| `model` | string | 模型名称，最多 200 字符 |
| `timeout` | number | 请求超时秒数，1–300 |
| `max_retries` | integer | 最大重试次数，0–5 |

请求示例：

```json
{
  "provider": "deepseek",
  "api_key": "sk-xxxxxxxx",
  "timeout": 45
}
```

成功响应与 4.2 相同，返回脱敏后的最新配置。

### 4.4 发起对话

`POST /api/agent/chat`

请求字段：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `messages` | array | 是 | 1–100 条消息，角色支持 `system` / `user` / `assistant` |
| `messages[].role` | string | 是 | 消息角色 |
| `messages[].content` | string | 是 | 消息内容，单条不超过 20 万字符 |
| `temperature` | number | 否 | 0–2，默认由上游决定 |
| `max_tokens` | integer | 否 | 1–32768，Anthropic 默认 1024 |
| `provider` | string | 否 | 本次请求临时切换提供商 |
| `model` | string | 否 | 本次请求临时切换模型 |
| `timeout` | number | 否 | 本次请求超时秒数，1–300 |
| `stream` | boolean | 否 | 当前版本不支持，传 `true` 会返回参数错误 |

请求示例：

```json
{
  "messages": [
    { "role": "system", "content": "你是一名网络安全助手，回答尽量简洁。" },
    { "role": "user", "content": "解释一下 SQL 注入的基本原理。" }
  ],
  "temperature": 0.7,
  "max_tokens": 800
}
```

成功响应：

```json
{
  "ok": true,
  "data": {
    "id": "chatcmpl-xxxx",
    "provider": "deepseek",
    "model": "deepseek-chat",
    "role": "assistant",
    "content": "SQL 注入是指……",
    "finish_reason": "stop",
    "usage": {
      "prompt_tokens": 32,
      "completion_tokens": 128,
      "total_tokens": 160
    },
    "latency_ms": 1830
  }
}
```

> **Windows PowerShell 5 提示**：`Invoke-RestMethod` 直接提交含中文的字符串时可能丢失编码，
> 建议先转换为 UTF-8 字节再提交：
>
> ```powershell
> $json = '{"messages":[{"role":"user","content":"你好"}]}'
> $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
> Invoke-RestMethod -Method Post http://127.0.0.1:8848/api/agent/chat `
>   -ContentType 'application/json; charset=utf-8' -Body $bytes
> ```

### 4.5 错误响应

统一格式：

```json
{
  "ok": false,
  "code": "AUTH_ERROR",
  "message": "API 密钥无效或无权访问（HTTP 401）",
  "details": { "status": 401 }
}
```

| code | HTTP | 说明 |
|---|---|---|
| `VALIDATION_ERROR` | 400 | 请求参数缺失或格式不合法 |
| `CONFIG_ERROR` | 400 | 提供商未知、缺少密钥或地址/模型配置错误 |
| `AUTH_ERROR` | 401 | 上游密钥无效或无权限 |
| `RATE_LIMIT` | 429 | 上游限流，重试仍失败 |
| `PROVIDER_ERROR` | 502 | 网络不可达或连接失败 |
| `UPSTREAM_ERROR` | 502 | 上游返回异常状态或无法解析的响应 |
| `TIMEOUT` | 504 | 请求上游超时 |
| `INTERNAL_ERROR` | 500 | 平台内部异常 |

## 5. Python 调用示例

```python
from agent import AgentClient, ConfigStore

client = AgentClient(ConfigStore())
result = client.chat({
    "messages": [
        {"role": "user", "content": "用一句话解释什么是 XSS"}
    ],
    "temperature": 0.5,
})
print(result["content"])
print(result["usage"])
```

临时切换提供商：

```python
result = client.chat(
    {"messages": [{"role": "user", "content": "你好"}]},
    overrides={"provider": "ollama", "model": "qwen2.5:7b"},
)
```

## 6. 扩展新提供商

1. 在 `config.py` 的 `PROVIDER_PRESETS` 中新增一个 `ProviderPreset`。
2. 若使用 OpenAI 兼容协议，无需新增适配器；若为全新协议，在 `providers.py` 中继承 `BaseProvider` 并实现 `build` / `parse`，然后注册到 `ADAPTERS`。
3. 在 `README.md` 的提供商表格中补充说明。
4. 在 `tests/test_agent.py` 中增加对应测试。

## 7. 运行测试

```powershell
cd E:\CTF工具包\platform
python -m unittest discover -s tests -v
```

测试使用本地 Mock HTTP 服务，不会发起真实的大模型请求，也不会消耗 API 额度。
