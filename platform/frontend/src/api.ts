/** 后端 API 封装：统一处理错误与 JSON 解析 */
import type {
  AgentConfig,
  AgentProvider,
  AgentReply,
  Catalog,
  EnvironmentInfo,
  LaunchResult,
  SelfTestResult,
  Tool,
} from './types'

/** 带错误码的 API 异常 */
export class ApiError extends Error {
  code: string
  status: number

  constructor(message: string, code = 'REQUEST_FAILED', status = 0) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

/** 通用 JSON 请求 */
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const message = data && data.message ? data.message : `请求失败（${response.status}）`
    throw new ApiError(message, data && data.code ? data.code : 'REQUEST_FAILED', response.status)
  }
  return data as T
}

/** 获取工具目录 */
export function fetchCatalog(): Promise<Catalog> {
  return request<Catalog>('/api/catalog')
}

/** 获取环境信息 */
export function fetchEnvironment(): Promise<EnvironmentInfo> {
  return request<EnvironmentInfo>('/api/environment')
}

/** 启动工具 */
export function launchTool(id: string, dry = false): Promise<LaunchResult> {
  return request<LaunchResult>('/api/launch', {
    method: 'POST',
    body: JSON.stringify({ id, dry }),
  })
}

/** 在资源管理器中定位工具 */
export function revealTool(id: string): Promise<LaunchResult> {
  return request<LaunchResult>('/api/reveal', {
    method: 'POST',
    body: JSON.stringify({ id }),
  })
}

/** 重建主工具清单 */
export function rescanTools(): Promise<{ ok: boolean; added: number; total: number; message: string }> {
  return request('/api/rescan', { method: 'POST', body: '{}' })
}

/** 执行平台自检 */
export function runSelfTest(): Promise<SelfTestResult> {
  return request<SelfTestResult>('/api/selftest')
}

/** 获取单个工具详情 */
export function fetchTool(id: string): Promise<{ ok: boolean; tool: Tool }> {
  return request(`/api/tool?id=${encodeURIComponent(id)}`)
}

/** 获取大模型提供商列表 */
export function fetchAgentProviders(): Promise<{ ok: boolean; data: AgentProvider[] }> {
  return request('/api/agent/providers')
}

/** 获取当前 Agent 配置 */
export function fetchAgentConfig(): Promise<{ ok: boolean; data: AgentConfig }> {
  return request('/api/agent/config')
}

/** 更新 Agent 配置 */
export function saveAgentConfig(changes: Record<string, unknown>): Promise<{ ok: boolean; data: AgentConfig }> {
  return request('/api/agent/config', {
    method: 'POST',
    body: JSON.stringify(changes),
  })
}

/** 发送对话请求（支持通过 AbortSignal 中止生成） */
export function sendAgentChat(
  payload: {
    messages: Array<{ role: string; content: string }>
    temperature?: number
    max_tokens?: number
    provider?: string
    model?: string
    timeout?: number
  },
  options?: { signal?: AbortSignal },
): Promise<{ ok: boolean; data: AgentReply }> {
  return request('/api/agent/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal: options?.signal,
  })
}
