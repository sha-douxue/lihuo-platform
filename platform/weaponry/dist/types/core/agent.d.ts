/** 大模型 Agent 统一 HTTP 客户端，浏览器与 Node.js 通用 */
/** 提供商信息 */
export interface AgentProvider {
    id: string;
    name: string;
    protocol: string;
    base_url: string;
    default_model: string;
    requires_key: boolean;
    env_key: string;
    description: string;
}
/** Agent 配置（密钥为脱敏值） */
export interface AgentConfig {
    provider: string;
    provider_name: string;
    protocol: string;
    base_url: string;
    model: string;
    timeout: number;
    max_retries: number;
    requires_key: boolean;
    has_api_key: boolean;
    api_key_masked: string;
    api_key_source: string;
    config_path: string;
}
/** 配置更新参数 */
export interface AgentConfigUpdate {
    provider?: string;
    api_key?: string;
    base_url?: string;
    model?: string;
    timeout?: number;
    max_retries?: number;
}
/** 对话消息 */
export interface AgentMessage {
    role: 'system' | 'user' | 'assistant' | string;
    content: string;
}
/** 对话请求参数 */
export interface AgentChatOptions {
    messages: AgentMessage[];
    temperature?: number;
    max_tokens?: number;
    provider?: string;
    model?: string;
    timeout?: number;
}
/** 对话响应 */
export interface AgentReply {
    id: string;
    provider: string;
    model: string;
    role: string;
    content: string;
    finish_reason: string;
    usage: {
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
    };
    latency_ms: number;
}
/** 最小 fetch 兼容类型，避免类型声明依赖 DOM 或 Node 类型库 */
export type FetchLike = (input: string, init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: unknown;
}) => Promise<{
    ok: boolean;
    status: number;
    json(): Promise<unknown>;
}>;
/** 客户端选项 */
export interface AgentClientOptions {
    /** 平台服务地址，同源部署时留空 */
    baseUrl?: string;
    /** 自定义 fetch 实现，便于测试或特殊运行时注入 */
    fetchImpl?: FetchLike;
    /** 客户端请求超时，单位毫秒，默认 60000 */
    timeoutMs?: number;
}
/** Agent 接口错误 */
export declare class AgentApiError extends Error {
    code: string;
    status: number;
    constructor(message: string, code?: string, status?: number);
}
/** Agent 客户端实例 */
export interface AgentClient {
    getProviders(): Promise<AgentProvider[]>;
    getConfig(): Promise<AgentConfig>;
    updateConfig(changes: AgentConfigUpdate): Promise<AgentConfig>;
    chat(options: AgentChatOptions): Promise<AgentReply>;
}
/**
 * 创建 Agent 客户端。
 * 所有方法失败时抛出 AgentApiError，包含服务端错误码与 HTTP 状态。
 */
export declare function createAgentClient(options?: AgentClientOptions): AgentClient;
