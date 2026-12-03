/** 工具类型定义 */
export type ToolKind = 'exe' | 'jar' | 'py' | 'bat' | 'url' | 'lnk' | 'dir'

export interface Tool {
  id: string
  name: string
  category: string
  path: string
  absPath: string
  kind: ToolKind | string
  desc: string
  tags: string[]
  terminal: boolean
  needs: string[]
  auto: boolean
  exists: boolean
  launchable: boolean
  size: number
  missingDeps: string[]
}

export interface Category {
  id: string
  name: string
  icon: string
  color: string
  desc: string
  count: number
}

export interface CatalogStats {
  total: number
  available: number
  missing: number
  categories: number
}

export interface Catalog {
  version: number
  generatedAt: string
  root: string
  categories: Category[]
  tools: Tool[]
  stats: CatalogStats
}

export interface RuntimeInfo {
  key: string
  name: string
  found: boolean
  path: string
  version: string
  bundled: boolean
  optional: boolean
  desc: string
}

export interface EnvironmentInfo {
  os: {
    platform: string
    name: string
    python: string
    arch: string
    root: string
  }
  runtimes: RuntimeInfo[]
  tools: CatalogStats
  server: {
    uptime: number
    pid: number
    port: number
  }
}

export interface LaunchResult {
  ok: boolean
  pid?: number | null
  message: string
  command?: string
}

export interface SelfTestCheck {
  name: string
  ok: boolean
  detail: string
}

export interface SelfTestResult {
  passed: number
  total: number
  ok: boolean
  checks: SelfTestCheck[]
  time: string
}

/** 视图标识 */
export type ViewKey =
  | 'tools'
  | 'favorites'
  | 'recent'
  | 'builtin'
  | 'agent'
  | 'env'
  | 'selftest'
  | 'help'

/** 大模型提供商 */
export interface AgentProvider {
  id: string
  name: string
  protocol: string
  base_url: string
  default_model: string
  requires_key: boolean
  env_key: string
  description: string
}

/** 当前 Agent 配置（密钥脱敏） */
export interface AgentConfig {
  provider: string
  provider_name: string
  protocol: string
  base_url: string
  model: string
  timeout: number
  max_retries: number
  requires_key: boolean
  has_api_key: boolean
  api_key_masked: string
  api_key_source: string
  config_path: string
}

/** Agent 对话响应 */
export interface AgentReply {
  id: string
  provider: string
  model: string
  role: string
  content: string
  finish_reason: string
  usage: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
  latency_ms: number
}

/** 一轮聊天消息 */
export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}
