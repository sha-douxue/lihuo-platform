/** AI 助手视图：大模型配置与对话界面 */
import {
  AlertCircle,
  ArrowDown,
  Binary,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CornerDownRight,
  Eraser,
  FileDigit,
  GitCompare,
  Hash,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  SendHorizontal,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Square,
  TriangleAlert,
  Type,
  User,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ApiError, fetchAgentConfig, fetchAgentProviders, saveAgentConfig, sendAgentChat } from '../api'
import type { AgentConfig, AgentProvider, AgentReply, ChatTurn } from '../types'
import type { BuiltinTab } from './BuiltinView'
import {
  DEFAULT_PARAMS,
  GenerationPanel,
  createGenState,
  createStages,
} from '../components/GenerationPanel'
import type { GenParams, GenState, GenStage } from '../components/GenerationPanel'
import { cx } from '../lib/format'

interface AgentViewProps {
  notify: (type: 'ok' | 'err' | 'info', text: string) => void
  /** 跳转并打开指定内置工具 */
  onOpenTool?: (tab: BuiltinTab) => void
}

interface ConfigForm {
  provider: string
  model: string
  base_url: string
  timeout: number
  max_retries: number
  api_key: string
}

/** 单条对话记录：在原有一轮消息基础上附加响应元信息 */
interface ChatItem extends ChatTurn {
  reply?: AgentReply
  at?: number
  interrupted?: boolean
}

/** 一次生成产出的版本快照 */
interface GenVersion {
  id: number
  content: string
  params: GenParams
  at: number
  interrupted: boolean
  chars: number
  tokens?: number
  latency?: number
}

/** 单次生成运行状态（用于定时器与中断控制） */
interface GenRun {
  id: number
  controller: AbortController
  messages: ChatItem[]
  params: GenParams
  startedAt: number
  progressFloor: number
  fullContent: string
  revealed: number
  responseReady: boolean
  revealDone: boolean
  revealDoneAt: number
  stopped: boolean
  finalized: boolean
  reply?: AgentReply
}

/** 生成面板时间轴：解析 0.45s，检索 0.65s，校验 0.45s */
const PARSE_MS = 450
const RETRIEVE_MS = 650
const CHECK_MS = 450
const STAGE_RANGES: Array<[number, number]> = [
  [0, 10],
  [10, 26],
  [26, 70],
  [70, 90],
  [90, 100],
]
const LENGTH_LABEL: Record<GenParams['length'], string> = { short: '简短', medium: '适中', long: '详尽' }
const STYLE_LABEL: Record<GenParams['style'], string> = { professional: '专业', concise: '简洁', creative: '创意' }
const AUDIENCE_LABEL: Record<GenParams['audience'], string> = { general: '通用', technical: '技术', beginner: '入门' }
const MAX_TOKENS: Record<GenParams['length'], number> = { short: 700, medium: 1024, long: 1600 }
const TEMPERATURE: Record<GenParams['style'], number> = { professional: 0.5, concise: 0.4, creative: 0.8 }
const WORKSPACE_KEY = 'lihuo-agent-workspace'

/** 将参数转换为请求体的生成要求描述 */
function buildInstruction(params: GenParams): string {
  const outline = params.outline.trim()
  return [
    `【生成要求】篇幅：${LENGTH_LABEL[params.length]}；风格：${STYLE_LABEL[params.style]}；目标读者：${AUDIENCE_LABEL[params.audience]}。`,
    outline ? `必须覆盖以下要点：${outline}。` : '',
    '请直接输出最终内容，保持结构清晰。',
  ]
    .filter(Boolean)
    .join('')
}

/** 计算各阶段状态与百分比 */
function computeStages(run: GenRun, now: number): GenStage[] {
  const elapsed = now - run.startedAt
  const stages: GenStage[] = createStages()
  const parseP = Math.min(1, elapsed / PARSE_MS)
  stages[0] = { ...stages[0], status: parseP >= 1 ? 'done' : 'running', percent: parseP * 100 }

  if (parseP >= 1) {
    const retrieveP = Math.min(1, (elapsed - PARSE_MS) / RETRIEVE_MS)
    stages[1] = { ...stages[1], status: retrieveP >= 1 ? 'done' : 'running', percent: retrieveP * 100 }

    if (retrieveP >= 1) {
      if (run.responseReady) {
        stages[2] = { ...stages[2], status: 'done', percent: 100 }
      } else {
        // 等待模型返回时渐进逼近 96%，避免长时间停在固定值
        const draftP = Math.min(96, 96 - 70 * Math.exp(-(elapsed - PARSE_MS - RETRIEVE_MS) / 5000))
        stages[2] = { ...stages[2], status: 'running', percent: draftP }
      }
    }
  }

  if (run.responseReady) {
    const total = Math.max(1, run.fullContent.length)
    const revealP = run.revealDone ? 100 : Math.min(100, (run.revealed / total) * 100)
    stages[3] = { ...stages[3], status: run.revealDone ? 'done' : 'running', percent: revealP }
  }

  if (run.revealDone) {
    const checkP = Math.min(1, (now - run.revealDoneAt) / CHECK_MS)
    stages[4] = { ...stages[4], status: checkP >= 1 ? 'done' : 'running', percent: checkP * 100 }
  }

  if (run.stopped) {
    const runningIndex = stages.findIndex((stage) => stage.status === 'running')
    const targetIndex = runningIndex >= 0 ? runningIndex : stages.findIndex((stage) => stage.status !== 'done')
    if (targetIndex >= 0) {
      stages[targetIndex] = { ...stages[targetIndex], status: 'error' }
    }
  }
  return stages
}

/** 根据阶段百分比计算整体进度 */
function overallProgress(stages: GenStage[]): number {
  return stages.reduce((total, stage, index) => {
    const [start, end] = STAGE_RANGES[index]
    return total + (stage.percent / 100) * (end - start)
  }, 0)
}

const SUGGESTIONS = [
  '用一句话解释 SQL 注入的原理',
  '帮我写一个 Base64 解码的 Python 脚本',
  '总结 CTF 隐写题的常见解题思路',
  '如何快速判断一道密码题的加密类型？',
]

/** AI 助手可一键联动的内置工具 */
const QUICK_TOOLS: Array<{ key: BuiltinTab; label: string; icon: typeof Binary }> = [
  { key: 'codec', label: '编码解码', icon: Binary },
  { key: 'hash', label: '哈希计算', icon: Hash },
  { key: 'base', label: '进制转换', icon: FileDigit },
  { key: 'text', label: '文本分析', icon: Type },
  { key: 'time', label: '时间戳', icon: Clock },
]

/** 输入框斜杠指令与内置工具的映射 */
const COMMANDS: Record<string, { tab: BuiltinTab; label: string }> = {
  '/codec': { tab: 'codec', label: '编码解码' },
  '/hash': { tab: 'hash', label: '哈希计算' },
  '/base': { tab: 'base', label: '进制转换' },
  '/text': { tab: 'text', label: '文本分析' },
  '/time': { tab: 'time', label: '时间戳' },
}

type FieldKey = 'model' | 'base_url' | 'timeout' | 'max_retries' | 'api_key'

/** 校验单个配置字段，返回错误提示（空字符串表示通过） */
function validateField(key: FieldKey, form: ConfigForm, config: AgentConfig | null): string {
  switch (key) {
    case 'model': {
      const model = form.model.trim()
      if (!model) return '请填写模型名称'
      if (model.length > 128) return '模型名称不能超过 128 个字符'
      return ''
    }
    case 'base_url': {
      const url = form.base_url.trim()
      if (!url) return ''
      if (!/^https?:\/\/[^\s]+$/i.test(url)) return '接口地址需以 http:// 或 https:// 开头'
      return ''
    }
    case 'timeout': {
      if (!Number.isInteger(form.timeout)) return '超时时间必须是整数'
      if (form.timeout < 1 || form.timeout > 300) return '超时时间需在 1 到 300 秒之间'
      return ''
    }
    case 'max_retries': {
      if (!Number.isInteger(form.max_retries)) return '重试次数必须是整数'
      if (form.max_retries < 0 || form.max_retries > 5) return '重试次数需在 0 到 5 之间'
      return ''
    }
    case 'api_key': {
      const key = form.api_key.trim()
      if (config?.requires_key && !config.has_api_key && !key) return '当前提供商需要 API 密钥'
      if (key && key.length < 8) return 'API 密钥长度至少 8 位'
      return ''
    }
    default:
      return ''
  }
}

/** 渲染行内代码片段 */
function renderInline(text: string): ReactNode[] {
  return text.split(/(`[^`\n]+`)/g).map((segment, index) => {
    if (segment.startsWith('`') && segment.endsWith('`') && segment.length > 2) {
      return (
        <code className="chat-inline-code" key={index}>
          {segment.slice(1, -1)}
        </code>
      )
    }
    return <span key={index}>{segment}</span>
  })
}

/** 将消息文本解析为代码块与普通文本，提升回答可读性 */
function renderContent(content: string): ReactNode {
  return content.split(/```/).map((part, index) => {
    // 奇数段为被 ``` 包裹的代码块
    if (index % 2 === 1) {
      const breakAt = part.indexOf('\n')
      const lang = breakAt >= 0 ? part.slice(0, breakAt).trim() : ''
      const code = breakAt >= 0 ? part.slice(breakAt + 1) : part
      return (
        <pre className="chat-code" key={index}>
          {lang && <span className="chat-code-lang">{lang}</span>}
          <code>{code.replace(/\n$/, '')}</code>
        </pre>
      )
    }
    return <span key={index}>{renderInline(part)}</span>
  })
}

/** AI 助手视图组件 */
export function AgentView({ notify, onOpenTool }: AgentViewProps) {
  const [providers, setProviders] = useState<AgentProvider[]>([])
  const [config, setConfig] = useState<AgentConfig | null>(null)
  const [form, setForm] = useState<ConfigForm>({
    provider: 'deepseek',
    model: '',
    base_url: '',
    timeout: 60,
    max_retries: 1,
    api_key: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [turns, setTurns] = useState<ChatItem[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  const [lastReply, setLastReply] = useState<AgentReply | null>(null)
  const [copiedIndex, setCopiedIndex] = useState(-1)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [showJump, setShowJump] = useState(false)
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [params, setParams] = useState<GenParams>(DEFAULT_PARAMS)
  const [gen, setGen] = useState<GenState>(() => createGenState())
  const [genCollapsed, setGenCollapsed] = useState(false)
  const [versions, setVersions] = useState<GenVersion[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [compareLeft, setCompareLeft] = useState<number | null>(null)
  const [compareRight, setCompareRight] = useState<number | null>(null)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [autoSavedAt, setAutoSavedAt] = useState('')
  const streamRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const lastRequestRef = useRef<ChatItem[] | null>(null)
  const atBottomRef = useRef(true)
  const runRef = useRef<GenRun | null>(null)
  const runSeqRef = useRef(0)
  const tickerRef = useRef<number | null>(null)
  const revealRef = useRef<number | null>(null)
  const revealStartRef = useRef<number | null>(null)
  const paramsRef = useRef<GenParams>(DEFAULT_PARAMS)
  const genRef = useRef<GenState>(gen)

  /** 加载提供商列表与当前配置 */
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [providerResult, configResult] = await Promise.all([
        fetchAgentProviders(),
        fetchAgentConfig(),
      ])
      setProviders(providerResult.data)
      setConfig(configResult.data)
      setForm({
        provider: configResult.data.provider,
        model: configResult.data.model,
        base_url: configResult.data.base_url,
        timeout: configResult.data.timeout,
        max_retries: configResult.data.max_retries,
        api_key: '',
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : '加载 Agent 配置失败'
      setError(message)
      notify('err', message)
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    void load()
  }, [load])

  /** 监听滚动位置，用于展示「回到底部」按钮 */
  const handleStreamScroll = () => {
    const element = streamRef.current
    if (!element) return
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight
    atBottomRef.current = distance < 80
    setShowJump(!atBottomRef.current)
  }

  /** 滚动对话区到底部 */
  const scrollToBottom = useCallback((smooth = true) => {
    const element = streamRef.current
    if (!element) return
    element.scrollTo({ top: element.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
    atBottomRef.current = true
    setShowJump(false)
  }, [])

  useEffect(() => {
    if (atBottomRef.current) scrollToBottom(false)
  }, [turns, sending, scrollToBottom])

  /** 发送中计时，提供更直观的等待反馈 */
  useEffect(() => {
    if (!sending) {
      setElapsed(0)
      return
    }
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      setElapsed(Math.round((Date.now() - startedAt) / 1000))
    }, 500)
    return () => window.clearInterval(timer)
  }, [sending])

  /** 输入框随内容自适应高度 */
  useEffect(() => {
    const element = composerRef.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 168)}px`
  }, [draft])

  const currentProvider = providers.find((item) => item.id === form.provider)
  const ready = Boolean(config) && !loading
  const missingKey = Boolean(config?.requires_key && !config.has_api_key)

  /** 判断配置表单是否存在未保存的修改 */
  const dirty = useMemo(() => {
    if (!config) return false
    return (
      form.provider !== config.provider ||
      form.model.trim() !== config.model ||
      form.base_url.trim() !== config.base_url ||
      form.timeout !== config.timeout ||
      form.max_retries !== config.max_retries ||
      Boolean(form.api_key.trim())
    )
  }, [config, form])

  /** 实时计算各字段校验结果 */
  const errors = useMemo<Record<FieldKey, string>>(
    () => ({
      model: validateField('model', form, config),
      base_url: validateField('base_url', form, config),
      timeout: validateField('timeout', form, config),
      max_retries: validateField('max_retries', form, config),
      api_key: validateField('api_key', form, config),
    }),
    [form, config],
  )

  /** 仅在字段被交互或提交后展示错误 */
  const fieldError = (key: FieldKey): string => (touched[key] || submitted ? errors[key] : '')

  /** 标记字段已交互，触发即时校验提示 */
  const touch = (key: FieldKey) => {
    setTouched((current) => ({ ...current, [key]: true }))
  }

  /** 跳转到指定内置工具 */
  const openTool = (tab: BuiltinTab, label: string) => {
    if (!onOpenTool) {
      notify('info', `请从左侧导航打开「内置工具 - ${label}」`)
      return
    }
    onOpenTool(tab)
    notify('ok', `已打开内置工具：${label}`)
  }

  /** 切换提供商时填充该提供商的默认模型与地址 */
  const changeProvider = (providerId: string) => {
    const provider = providers.find((item) => item.id === providerId)
    setForm((current) => ({
      ...current,
      provider: providerId,
      model: provider?.default_model ?? '',
      base_url: provider?.base_url ?? '',
    }))
  }

  /** 保存配置 */
  const saveConfig = async () => {
    setSubmitted(true)
    const firstInvalid = (Object.keys(errors) as FieldKey[]).find((key) => errors[key])
    if (firstInvalid) {
      notify('err', errors[firstInvalid])
      return
    }
    const timeout = Number(form.timeout)
    const retries = Number(form.max_retries)

    setSaving(true)
    try {
      const changes: Record<string, unknown> = {
        provider: form.provider,
        model: form.model.trim(),
        base_url: form.base_url.trim(),
        timeout,
        max_retries: retries,
      }
      if (form.api_key.trim()) changes.api_key = form.api_key.trim()
      const result = await saveAgentConfig(changes)
      setConfig(result.data)
      setForm((current) => ({
        ...current,
        model: result.data.model,
        base_url: result.data.base_url,
        timeout: result.data.timeout,
        max_retries: result.data.max_retries,
        api_key: '',
      }))
      notify('ok', '模型配置已保存')
    } catch (err) {
      const message = err instanceof Error ? err.message : '保存配置失败'
      notify('err', message)
    } finally {
      setSaving(false)
    }
  }

  /** 清理生成定时器 */
  const stopTimers = () => {
    if (tickerRef.current !== null) {
      window.clearInterval(tickerRef.current)
      tickerRef.current = null
    }
    if (revealRef.current !== null) {
      window.clearInterval(revealRef.current)
      revealRef.current = null
    }
    if (revealStartRef.current !== null) {
      window.clearTimeout(revealStartRef.current)
      revealStartRef.current = null
    }
  }

  /** 记录一个生成版本快照 */
  const pushVersion = (content: string, versionParams: GenParams, interrupted: boolean, reply?: AgentReply) => {
    const version: GenVersion = {
      id: Date.now(),
      content,
      params: versionParams,
      at: Date.now(),
      interrupted,
      chars: content.length,
      tokens: reply?.usage.total_tokens,
      latency: reply?.latency_ms,
    }
    setVersions((prev) => [...prev.slice(-3), version])
  }

  /** 生成结束后写入消息与版本 */
  const finalizeRun = (run: GenRun) => {
    const reply = run.reply
    setTurns([...run.messages, { role: 'assistant', content: run.fullContent, reply, at: Date.now() }])
    if (reply) setLastReply(reply)
    pushVersion(run.fullContent, run.params, false, reply)
    setSending(false)
    abortRef.current = null
    runRef.current = null
    setGen((prev) => ({
      ...prev,
      active: false,
      completed: true,
      interrupted: false,
      progress: 100,
      partial: run.fullContent,
      elapsed: Date.now() - run.startedAt,
    }))
    atBottomRef.current = true
  }

  /** 启动阶段推进定时器（200ms 刷新，满足 300ms 内响应） */
  const startTicker = (run: GenRun) => {
    if (tickerRef.current !== null) window.clearInterval(tickerRef.current)
    tickerRef.current = window.setInterval(() => {
      if (runRef.current?.id !== run.id) return
      const stages = computeStages(run, Date.now())
      const overall = overallProgress(stages)
      const done = stages.every((stage) => stage.status === 'done')
      setGen((prev) => ({
        ...prev,
        stages,
        progress: run.responseReady ? overall : Math.max(run.progressFloor, overall),
        elapsed: Date.now() - run.startedAt,
        active: !done && !run.stopped,
        completed: done,
      }))
      if (done && !run.finalized) {
        run.finalized = true
        stopTimers()
        finalizeRun(run)
      }
    }, 200)
  }

  /** 渐进式展示已生成内容，支持随时中断保留 */
  const startReveal = (run: GenRun) => {
    run.responseReady = true
    run.revealed = 0
    setGen((prev) => ({ ...prev, partial: '' }))
    const content = run.fullContent
    if (!content) {
      run.revealDone = true
      run.revealDoneAt = Date.now()
      return
    }
    const step = Math.max(1, Math.ceil(content.length / 55))
    revealRef.current = window.setInterval(() => {
      if (runRef.current?.id !== run.id) return
      run.revealed = Math.min(content.length, run.revealed + step)
      setGen((prev) => ({ ...prev, partial: content.slice(0, run.revealed) }))
      if (run.revealed >= content.length) {
        if (revealRef.current !== null) window.clearInterval(revealRef.current)
        revealRef.current = null
        run.revealDone = true
        run.revealDoneAt = Date.now()
      }
    }, 40)
  }

  /** 执行一轮生成（messages 已包含本次用户输入） */
  const runChat = (messages: ChatItem[], nextParams: GenParams = paramsRef.current, floor = 0) => {
    const runId = ++runSeqRef.current
    const controller = new AbortController()
    const run: GenRun = {
      id: runId,
      controller,
      messages,
      params: nextParams,
      startedAt: Date.now(),
      progressFloor: floor,
      fullContent: '',
      revealed: 0,
      responseReady: false,
      revealDone: false,
      revealDoneAt: 0,
      stopped: false,
      finalized: false,
    }
    runRef.current = run
    abortRef.current = controller
    lastRequestRef.current = messages
    atBottomRef.current = true
    setTurns(messages)
    setSending(true)
    setError('')
    setCompareOpen(false)
    setGenCollapsed(false)
    setGen({
      active: true,
      stages: createStages(),
      partial: '',
      progress: floor,
      interrupted: false,
      completed: false,
      startedAt: run.startedAt,
      elapsed: 0,
    })
    startTicker(run)
    void (async () => {
      try {
        const payloadMessages = messages.map(({ role, content }) => ({ role, content }))
        const lastIndex = payloadMessages.length - 1
        if (lastIndex >= 0 && payloadMessages[lastIndex].role === 'user') {
          payloadMessages[lastIndex] = {
            ...payloadMessages[lastIndex],
            content: `${payloadMessages[lastIndex].content}\n\n${buildInstruction(nextParams)}`,
          }
        }
        const result = await sendAgentChat(
          {
            messages: payloadMessages,
            temperature: TEMPERATURE[nextParams.style],
            max_tokens: MAX_TOKENS[nextParams.length],
          },
          { signal: controller.signal },
        )
        if (runRef.current?.id !== runId || run.stopped) return
        run.reply = result.data
        run.fullContent = result.data.content
        setLastReply(result.data)
        // 保证阶段顺序：等解析与检索阶段走完再进入内容撰写
        const delay = Math.max(0, run.startedAt + PARSE_MS + RETRIEVE_MS + 150 - Date.now())
        if (delay > 0) {
          revealStartRef.current = window.setTimeout(() => {
            revealStartRef.current = null
            if (runRef.current?.id === runId) startReveal(run)
          }, delay)
        } else {
          startReveal(run)
        }
      } catch (err) {
        if (runRef.current?.id !== runId) return
        if (run.stopped) return
        stopTimers()
        runRef.current = null
        abortRef.current = null
        setSending(false)
        setGen((prev) => ({
          ...prev,
          active: false,
          stages: prev.stages.map((stage) =>
            stage.status === 'running' ? { ...stage, status: 'error' } : stage,
          ),
        }))
        if (err instanceof Error && err.name === 'AbortError') {
          notify('info', '已停止生成')
          return
        }
        const message =
          err instanceof ApiError ? `${err.code}：${err.message}` : err instanceof Error ? err.message : '调用失败'
        setError(message)
        notify('err', message)
      }
    })()
  }

  /** 发送当前输入内容 */
  const send = () => {
    const text = draft.trim()
    if (!text || sending) return
    // 斜杠指令：直接联动内置工具，不消耗模型调用
    const command = COMMANDS[text.toLowerCase()]
    if (command) {
      setDraft('')
      openTool(command.tab, command.label)
      return
    }
    if (!config) {
      notify('err', '配置尚未加载完成，请稍后再试')
      return
    }
    if (config.requires_key && !config.has_api_key) {
      notify('err', '当前提供商未配置 API 密钥，请先在左侧填写并保存')
      return
    }
    const messages: ChatItem[] = [...turns, { role: 'user', content: text, at: Date.now() }]
    setDraft('')
    runChat(messages)
  }

  /** 重新生成最后一条回答 */
  const regenerate = () => {
    if (sending) return
    let lastUser = -1
    for (let index = turns.length - 1; index >= 0; index -= 1) {
      if (turns[index].role === 'user') {
        lastUser = index
        break
      }
    }
    if (lastUser < 0) return
    runChat(turns.slice(0, lastUser + 1))
  }

  /** 重试上一次失败的请求 */
  const retry = () => {
    if (sending || !lastRequestRef.current) return
    runChat(lastRequestRef.current)
  }

  /** 中断当前生成并保留已生成内容 */
  const interruptGeneration = () => {
    const run = runRef.current
    if (!run) return
    run.stopped = true
    run.finalized = true
    const partial = run.fullContent.slice(0, run.revealed)
    run.controller.abort()
    stopTimers()
    runRef.current = null
    abortRef.current = null
    setSending(false)
    setGen((prev) => ({
      ...prev,
      active: false,
      interrupted: true,
      completed: false,
      stages: computeStages(run, Date.now()),
      partial: partial || prev.partial,
    }))
    if (partial.trim()) {
      setTurns([...run.messages, { role: 'assistant', content: partial, at: Date.now(), interrupted: true }])
      pushVersion(partial, run.params, true)
      notify('info', '已中断生成，已保留当前内容')
    } else {
      notify('info', '已中断生成')
    }
  }

  /** 中断后继续生成 */
  const resumeGeneration = () => {
    const messages = lastRequestRef.current
    if (!messages) return
    runChat(messages, paramsRef.current)
  }

  /** 调整生成参数：生成中立即应用并重跑后续阶段 */
  const applyParams = (patch: Partial<GenParams>) => {
    const next = { ...paramsRef.current, ...patch }
    paramsRef.current = next
    setParams(next)
    const run = runRef.current
    const needRestart = 'length' in patch || 'style' in patch || 'audience' in patch
    if (!run || !needRestart) return
    const floor = Math.min(88, Math.max(26, genRef.current.progress))
    run.stopped = true
    run.finalized = true
    run.controller.abort()
    stopTimers()
    runRef.current = null
    notify('info', '参数已更新，正在应用到后续生成')
    runChat(run.messages, next, floor)
  }

  /** 复制当前进度下的内容 */
  const copyProgress = async () => {
    const text = genRef.current.partial
    if (!text) {
      notify('info', '暂无可复制的生成内容')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      notify('ok', '已复制当前生成内容')
    } catch {
      notify('err', '复制失败，请手动选择文本')
    }
  }

  /** 打开版本对比面板 */
  const openCompare = () => {
    if (versions.length < 2) {
      notify('info', '至少生成两个版本后才能对比')
      return
    }
    setCompareLeft(versions[versions.length - 2].id)
    setCompareRight(versions[versions.length - 1].id)
    setCompareOpen(true)
  }

  /** 采用指定版本作为当前结果 */
  const adoptVersion = (version: GenVersion) => {
    const next = [...turns]
    let target = -1
    for (let index = next.length - 1; index >= 0; index -= 1) {
      if (next[index].role === 'assistant') {
        target = index
        break
      }
    }
    if (target >= 0) {
      next[target] = { ...next[target], content: version.content, interrupted: false }
    } else {
      next.push({ role: 'assistant', content: version.content, at: Date.now() })
    }
    setTurns(next)
    setCompareOpen(false)
    notify('ok', '已采用该版本')
  }

  /** 基于上文续写 */
  const continueWriting = () => {
    if (sending) return
    const messages: ChatItem[] = [
      ...turns,
      { role: 'user', content: '请基于上文继续补充，保持原有风格与结构，不要重复已有内容。', at: Date.now() },
    ]
    runChat(messages)
  }

  /** 跳到生成面板调整参数 */
  const adjustGeneration = () => {
    setGenCollapsed(false)
    setOutlineOpen(true)
    notify('info', '可在生成面板或输入区调整篇幅、风格与读者')
  }

  /** 停止当前生成（兼容原有入口） */
  const stop = () => interruptGeneration()

  /** 复制消息内容 */
  const copyMessage = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIndex(index)
      notify('ok', '已复制到剪贴板')
      window.setTimeout(() => setCopiedIndex(-1), 1600)
    } catch {
      notify('err', '复制失败，请手动选择文本复制')
    }
  }

  /** 使用预设问题填充输入框 */
  const useSuggestion = (text: string) => {
    setDraft(text)
    composerRef.current?.focus()
  }

  /** 清空当前对话与生成状态 */
  const clearChat = () => {
    runRef.current?.controller.abort()
    runRef.current = null
    abortRef.current = null
    stopTimers()
    setSending(false)
    setTurns([])
    setError('')
    setLastReply(null)
    lastRequestRef.current = null
    setGen(createGenState())
    setVersions([])
    setCompareOpen(false)
    try {
      window.localStorage.removeItem(WORKSPACE_KEY)
    } catch {
      // 忽略存储不可用
    }
  }

  /** 循环切换生成参数 */
  const cycleLength = () => {
    const order: Array<GenParams['length']> = ['short', 'medium', 'long']
    applyParams({ length: order[(order.indexOf(paramsRef.current.length) + 1) % order.length] })
  }
  const cycleStyle = () => {
    const order: Array<GenParams['style']> = ['professional', 'concise', 'creative']
    applyParams({ style: order[(order.indexOf(paramsRef.current.style) + 1) % order.length] })
  }
  const cycleAudience = () => {
    const order: Array<GenParams['audience']> = ['general', 'technical', 'beginner']
    applyParams({ audience: order[(order.indexOf(paramsRef.current.audience) + 1) % order.length] })
  }

  /** 同步生成状态到 ref，供定时器与回调读取 */
  useEffect(() => {
    genRef.current = gen
  }, [gen])

  /** 恢复本地草稿与历史版本 */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(WORKSPACE_KEY)
      if (!raw) return
      const data = JSON.parse(raw) as { turns?: ChatItem[]; versions?: GenVersion[]; params?: GenParams }
      if (Array.isArray(data.turns)) setTurns(data.turns)
      if (Array.isArray(data.versions)) setVersions(data.versions.slice(-4))
      if (data.params) {
        const restored = { ...DEFAULT_PARAMS, ...data.params }
        setParams(restored)
        paramsRef.current = restored
      }
    } catch {
      // 忽略损坏的本地草稿
    }
  }, [])

  /** 自动保存对话、版本与参数 */
  useEffect(() => {
    try {
      window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ turns, versions, params }))
      setAutoSavedAt(new Date().toLocaleTimeString('zh-CN', { hour12: false }))
    } catch {
      // 忽略存储不可用
    }
  }, [turns, versions, params])

  /** 节点卸载时清理定时器与请求 */
  useEffect(() => {
    return () => {
      stopTimers()
      runRef.current?.controller.abort()
    }
  }, [])

  const userTurns = turns.filter((turn) => turn.role === 'user').length
  const compareLeftVersion = versions.find((version) => version.id === compareLeft) ?? versions[versions.length - 2]
  const compareRightVersion = versions.find((version) => version.id === compareRight) ?? versions[versions.length - 1]
  const showGenPanel = gen.active || gen.completed || gen.interrupted

  return (
    <div className="fade-in">
      <div className="page-head">
        <div>
          <h1 className="page-title">
            AI <span className="accent">助手</span>
          </h1>
          <p className="page-desc">
            通过统一 Agent 接口连接大模型。支持 DeepSeek、OpenAI、Kimi、通义、智谱、Ollama 本地模型等。
          </p>
        </div>
        <div className="stat-row">
          {config && (
            <span className="stat-chip">
              当前模型 <b>{config.model}</b>
            </span>
          )}
          {config?.requires_key === false && <span className="stat-chip">本地模型</span>}
          {turns.length > 0 && <span className="stat-chip">对话轮次 <b>{userTurns}</b></span>}
        </div>
      </div>

      <div className="agent-layout">
        <section className="panel agent-side">
          <div className="agent-side-head">
            <div className="agent-side-icon">
              <Settings2 size={16} />
            </div>
            <div className="agent-side-title">
              <h3>模型配置</h3>
              <p>选择提供商并填写访问参数</p>
            </div>
            <span
              className={cx(
                'status-pill',
                loading ? 'neutral' : missingKey ? 'warn' : ready ? 'ok' : 'neutral',
              )}
            >
              <span className="dot" />
              {loading ? '读取中' : missingKey ? '缺少密钥' : ready ? '就绪' : '未连接'}
            </span>
          </div>

          {loading ? (
            <div className="agent-skeleton">
              <div className="skeleton-line" style={{ width: '38%' }} />
              <div className="skeleton-line tall" />
              <div className="skeleton-line" style={{ width: '62%' }} />
              <div className="skeleton-line tall" />
              <div className="skeleton-line" style={{ width: '48%' }} />
              <div className="skeleton-line tall" />
            </div>
          ) : (
            <>
              <div className="field">
                <div className="field-head">
                  <span>提供商</span>
                  <span className="spacer" />
                  {currentProvider && (
                    <span className={cx('badge', currentProvider.requires_key ? 'accent' : 'ok')}>
                      {currentProvider.requires_key ? '云端 API' : '本地运行'}
                    </span>
                  )}
                </div>
                <div className="provider-grid">
                  {providers.map((provider) => {
                    const active = form.provider === provider.id
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        className={cx('provider-card', active && 'active')}
                        onClick={() => changeProvider(provider.id)}
                        aria-pressed={active}
                      >
                        <span className="provider-name">{provider.name}</span>
                        <span className="provider-proto">{provider.protocol}</span>
                        {active && <Check size={13} className="provider-check" />}
                      </button>
                    )
                  })}
                </div>
                {currentProvider && <div className="agent-hint">{currentProvider.description}</div>}
              </div>

              <div className="field">
                <div className="field-head"><span>模型名称</span></div>
                <input
                  className={cx('input', fieldError('model') && 'invalid')}
                  value={form.model}
                  onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
                  onBlur={() => touch('model')}
                  aria-invalid={Boolean(fieldError('model'))}
                  aria-describedby={fieldError('model') ? 'agent-model-error' : undefined}
                  placeholder="例如 qwen2:7b-instruct-q4_K_M"
                  spellCheck={false}
                />
                {fieldError('model') && (
                  <div className="field-error" id="agent-model-error">
                    <AlertCircle size={11} />
                    {fieldError('model')}
                  </div>
                )}
              </div>

              <div className="field">
                <div className="field-head"><span>接口地址</span></div>
                <input
                  className={cx('input', fieldError('base_url') && 'invalid')}
                  value={form.base_url}
                  onChange={(event) => setForm((current) => ({ ...current, base_url: event.target.value }))}
                  onBlur={() => touch('base_url')}
                  aria-invalid={Boolean(fieldError('base_url'))}
                  aria-describedby={fieldError('base_url') ? 'agent-base-error' : undefined}
                  placeholder="留空使用预设地址"
                  spellCheck={false}
                />
                {fieldError('base_url') && (
                  <div className="field-error" id="agent-base-error">
                    <AlertCircle size={11} />
                    {fieldError('base_url')}
                  </div>
                )}
              </div>

              <div className="field">
                <div className="field-head">
                  <KeyRound size={12} />
                  <span>API 密钥</span>
                  <span className="spacer" />
                  {config && (
                    config.has_api_key ? (
                      <span className="badge ok">已配置 {config.api_key_masked}</span>
                    ) : (
                      <span className={cx('badge', config.requires_key ? 'warn' : 'neutral')}>
                        {config.requires_key ? '未配置' : '无需密钥'}
                      </span>
                    )
                  )}
                </div>
                <input
                  className={cx('input', fieldError('api_key') && 'invalid')}
                  type="password"
                  value={form.api_key}
                  onChange={(event) => setForm((current) => ({ ...current, api_key: event.target.value }))}
                  onBlur={() => touch('api_key')}
                  aria-invalid={Boolean(fieldError('api_key'))}
                  aria-describedby={fieldError('api_key') ? 'agent-key-error' : undefined}
                  placeholder={config?.has_api_key ? '留空保持现有密钥不变' : '输入 API 密钥'}
                  autoComplete="off"
                />
                {fieldError('api_key') && (
                  <div className="field-error" id="agent-key-error">
                    <AlertCircle size={11} />
                    {fieldError('api_key')}
                  </div>
                )}
              </div>

              <button
                type="button"
                className={cx('agent-advanced-toggle', advancedOpen && 'open')}
                onClick={() => setAdvancedOpen((value) => !value)}
                aria-expanded={advancedOpen}
              >
                <ChevronDown size={14} />
                高级设置
                <span className="spacer" />
                <span className="agent-advanced-summary">
                  {form.timeout}s · 重试 {form.max_retries}
                </span>
              </button>

              {advancedOpen && (
                <div className="agent-two-col agent-advanced-body">
                  <div className="field">
                    <div className="field-head"><span>超时（秒）</span></div>
                    <input
                      className={cx('input', fieldError('timeout') && 'invalid')}
                      type="number"
                      min={1}
                      max={300}
                      value={form.timeout}
                      onChange={(event) => setForm((current) => ({ ...current, timeout: Number(event.target.value) }))}
                      onBlur={() => touch('timeout')}
                      aria-invalid={Boolean(fieldError('timeout'))}
                      aria-describedby={fieldError('timeout') ? 'agent-timeout-error' : undefined}
                    />
                    {fieldError('timeout') && (
                      <div className="field-error" id="agent-timeout-error">
                        <AlertCircle size={11} />
                        {fieldError('timeout')}
                      </div>
                    )}
                  </div>
                  <div className="field">
                    <div className="field-head"><span>重试次数</span></div>
                    <input
                      className={cx('input', fieldError('max_retries') && 'invalid')}
                      type="number"
                      min={0}
                      max={5}
                      value={form.max_retries}
                      onChange={(event) => setForm((current) => ({ ...current, max_retries: Number(event.target.value) }))}
                      onBlur={() => touch('max_retries')}
                      aria-invalid={Boolean(fieldError('max_retries'))}
                      aria-describedby={fieldError('max_retries') ? 'agent-retries-error' : undefined}
                    />
                    {fieldError('max_retries') && (
                      <div className="field-error" id="agent-retries-error">
                        <AlertCircle size={11} />
                        {fieldError('max_retries')}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <button
                className="btn primary"
                style={{ width: '100%', marginTop: 4 }}
                onClick={() => void saveConfig()}
                disabled={saving || loading}
              >
                {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
                {saving ? '保存中…' : dirty ? '保存修改' : '保存配置'}
                {dirty && !saving && <span className="agent-dirty-dot" />}
              </button>

              {config && (
                <div className="agent-meta">
                  <div><span>协议</span>{config.protocol}</div>
                  <div><span>密钥来源</span>{config.api_key_source === 'env' ? '环境变量' : config.api_key_source === 'file' ? '本地配置' : '无'}</div>
                  <div><span>配置文件</span><code>{config.config_path}</code></div>
                </div>
              )}

              {config && !config.requires_key && (
                <div className="alert info">
                  当前使用本地 Ollama 模型，请确认 Ollama 服务已启动且已拉取该模型。
                </div>
              )}
            </>
          )}
        </section>

        <section className="panel chat-panel">
          <div className="chat-head">
            <div className="chat-head-brand">
              <div className="chat-head-icon"><Bot size={17} /></div>
              <div>
                <div className="chat-head-title">内容生成工作台</div>
                <div className="chat-head-sub">
                  {config ? `${config.provider_name} · ${config.model}` : '正在读取模型配置…'}
                </div>
              </div>
            </div>
            <div className="chat-head-actions">
              {config && (
                <span className={cx('status-pill', missingKey ? 'warn' : 'ok')}>
                  <span className="dot" />
                  {missingKey ? '待配置密钥' : '连接正常'}
                </span>
              )}
              {versions.length > 0 && (
                <button className="btn small ghost" onClick={openCompare}>
                  <GitCompare size={13} />
                  版本 {versions.length}
                </button>
              )}
              <button className="btn small ghost" onClick={clearChat} disabled={turns.length === 0 || sending}>
                <Eraser size={13} />
                清空对话
              </button>
            </div>
          </div>

          {showGenPanel && (
            <GenerationPanel
              state={gen}
              params={params}
              collapsed={genCollapsed}
              onToggleCollapse={() => setGenCollapsed((value) => !value)}
              onParamsChange={applyParams}
              onInterrupt={interruptGeneration}
              onCopy={() => void copyProgress()}
              onResume={resumeGeneration}
            />
          )}

          <div className="chat-stream" ref={streamRef} onScroll={handleStreamScroll}>
            {turns.length === 0 && !sending && (
              <div className="chat-empty">
                <div className="chat-empty-orb">
                  <div className="chat-empty-icon"><Sparkles size={24} /></div>
                </div>
                <h3>开始一段对话</h3>
                <p>可以直接提问，或选择下面的示例。所有请求都通过平台统一 Agent 接口发送。</p>
                <div className="chat-chips">
                  {SUGGESTIONS.map((item) => (
                    <button key={item} className="chat-chip" onClick={() => useSuggestion(item)}>
                      <Sparkles size={12} />
                      {item}
                    </button>
                  ))}
                </div>
                <div className="chat-empty-tip">
                  <span className="kbd">Ctrl</span> + <span className="kbd">Enter</span> 快速发送
                </div>
                <div className="quick-tools">
                  <div className="quick-tools-title">快捷调用内置工具</div>
                  <div className="quick-tool-grid">
                    {QUICK_TOOLS.map((item) => {
                      const Icon = item.icon
                      return (
                        <button
                          key={item.key}
                          className="quick-tool"
                          onClick={() => openTool(item.key, item.label)}
                        >
                          <Icon size={13} />
                          {item.label}
                        </button>
                      )
                    })}
                  </div>
                  <div className="chat-empty-tip">
                    或在输入框发送 <code className="chat-inline-code">/codec</code>、
                    <code className="chat-inline-code">/hash</code> 等指令直达
                  </div>
                </div>
              </div>
            )}

            {turns.map((turn, index) => (
              <div key={index} className={cx('chat-msg', turn.role)}>
                <div className="chat-avatar">
                  {turn.role === 'user' ? <User size={14} /> : <Bot size={14} />}
                </div>
                <div className="chat-msg-main">
                  <div className="chat-bubble">
                    {turn.role === 'assistant' ? renderContent(turn.content) : turn.content}
                  </div>
                  {turn.role === 'assistant' && (
                    <div className="chat-msg-meta">
                      {turn.reply && (
                        <>
                          <span>{(turn.reply.latency_ms / 1000).toFixed(1)}s</span>
                          <span>{turn.reply.usage.total_tokens} tokens</span>
                          {turn.reply.finish_reason && <span>{turn.reply.finish_reason}</span>}
                        </>
                      )}
                      <button className="chat-mini-btn" onClick={() => void copyMessage(turn.content, index)}>
                        {copiedIndex === index ? <Check size={12} /> : <Copy size={12} />}
                        {copiedIndex === index ? '已复制' : '复制'}
                      </button>
                      {turn.interrupted && <span className="chat-interrupted">已中断</span>}
                      {index === turns.length - 1 && !sending && (
                        <>
                          <button className="chat-mini-btn" onClick={adjustGeneration}>
                            <SlidersHorizontal size={12} />
                            调整
                          </button>
                          <button className="chat-mini-btn" onClick={regenerate}>
                            <RefreshCw size={12} />
                            重写
                          </button>
                          <button className="chat-mini-btn" onClick={continueWriting}>
                            <CornerDownRight size={12} />
                            续写
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="chat-msg assistant">
                <div className="chat-avatar"><Bot size={14} /></div>
                <div className="chat-bubble chat-thinking">
                  <span className="typing-dots"><i /><i /><i /></span>
                  模型正在生成回答{elapsed > 0 ? ` · ${elapsed}s` : '…'}
                </div>
              </div>
            )}
          </div>

          {showJump && (
            <button className="chat-jump" onClick={() => scrollToBottom()} title="回到底部">
              <ArrowDown size={15} />
            </button>
          )}

          {error && (
            <div className="alert warn chat-error">
              <TriangleAlert size={13} />
              <span>{error}</span>
              {lastRequestRef.current && (
                <button className="btn small ghost" onClick={retry} disabled={sending}>
                  <RefreshCw size={12} />
                  重试
                </button>
              )}
            </div>
          )}

          {compareOpen && compareLeftVersion && compareRightVersion && (
            <div className="compare-panel">
              <div className="compare-head">
                <div className="compare-head-text">
                  <h4>版本对比</h4>
                  <p>共 {versions.length} 个版本，可并排查看后择优保留</p>
                </div>
                <button className="btn small ghost" onClick={() => setCompareOpen(false)}>
                  关闭
                </button>
              </div>
              <div className="compare-selects">
                <select
                  className="select"
                  value={compareLeftVersion.id}
                  onChange={(event) => setCompareLeft(Number(event.target.value))}
                  aria-label="左侧版本"
                >
                  {versions.map((version, index) => (
                    <option key={version.id} value={version.id}>
                      版本 {index + 1} · {version.chars} 字
                    </option>
                  ))}
                </select>
                <span className="compare-vs">VS</span>
                <select
                  className="select"
                  value={compareRightVersion.id}
                  onChange={(event) => setCompareRight(Number(event.target.value))}
                  aria-label="右侧版本"
                >
                  {versions.map((version, index) => (
                    <option key={version.id} value={version.id}>
                      版本 {index + 1} · {version.chars} 字
                    </option>
                  ))}
                </select>
              </div>
              <div className="compare-grid">
                {[compareLeftVersion, compareRightVersion].map((version) => (
                  <div className="compare-col" key={version.id}>
                    <div className="compare-col-head">
                      <span>
                        版本 {versions.indexOf(version) + 1} · {version.chars} 字
                      </span>
                      <button className="btn small primary" onClick={() => adoptVersion(version)}>
                        采用此版本
                      </button>
                    </div>
                    <div className="compare-meta">
                      {LENGTH_LABEL[version.params.length]} · {STYLE_LABEL[version.params.style]} ·{' '}
                      {AUDIENCE_LABEL[version.params.audience]}
                      {version.interrupted ? ' · 已中断' : ''}
                    </div>
                    <div className="compare-content">{renderContent(version.content)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="chat-composer">
            <div className="composer-toolbar">
              <button className="param-chip" onClick={cycleLength} type="button">
                篇幅 · {LENGTH_LABEL[params.length]}
              </button>
              <button className="param-chip" onClick={cycleStyle} type="button">
                风格 · {STYLE_LABEL[params.style]}
              </button>
              <button className="param-chip" onClick={cycleAudience} type="button">
                读者 · {AUDIENCE_LABEL[params.audience]}
              </button>
              <button
                className={cx('param-chip', params.outline && 'active')}
                onClick={() => setOutlineOpen((value) => !value)}
                type="button"
              >
                要点 {params.outline ? '已设' : '未设'}
              </button>
              <span className="auto-save-hint">{autoSavedAt ? `草稿已保存 ${autoSavedAt}` : ''}</span>
            </div>
            {outlineOpen && (
              <input
                className="input composer-outline"
                value={params.outline}
                onChange={(event) => applyParams({ outline: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault()
                }}
                placeholder="填写必须覆盖的要点，用顿号分隔"
                spellCheck={false}
              />
            )}
            <div className="chat-input-wrap">
              <textarea
                ref={composerRef}
                className="textarea chat-textarea"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                    event.preventDefault()
                    send()
                  }
                }}
                placeholder="输入问题，Ctrl + Enter 发送…"
                spellCheck={false}
              />
              <div className="chat-input-hint">
                <span>{draft.length} 字符</span>
              </div>
            </div>
            <div className="chat-composer-foot">
              <span className="label-sm">
                {lastReply
                  ? `上次响应 ${(lastReply.latency_ms / 1000).toFixed(1)} 秒 · ${lastReply.usage.total_tokens} tokens`
                  : '支持多轮对话，可用 /codec 等指令调用工具'}
              </span>
              <div className="chat-composer-actions">
                {sending ? (
                  <button className="btn danger" onClick={stop}>
                    <Square size={12} fill="currentColor" />
                    停止生成
                  </button>
                ) : (
                  <button className="btn primary" onClick={send} disabled={!draft.trim() || !config}>
                    <SendHorizontal size={14} />
                    发送
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {config?.has_api_key && (
        <div className="agent-footnote">
          <CheckCircle2 size={13} />
          密钥仅保存在本机，读取接口始终返回脱敏值。
        </div>
      )}
    </div>
  )
}
