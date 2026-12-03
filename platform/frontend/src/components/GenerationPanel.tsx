/** 内容生成过程面板：阶段进度、实时参数、中间内容与中断控制 */
import {
  CheckCircle2,
  ChevronDown,
  Circle,
  ClipboardCopy,
  Loader2,
  Pause,
  Play,
  Wand2,
  XCircle,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { cx } from '../lib/format'

/** 单个生成阶段的状态 */
export type GenStageStatus = 'idle' | 'running' | 'done' | 'error'

/** 生成阶段定义 */
export interface GenStage {
  key: string
  label: string
  desc: string
  status: GenStageStatus
  percent: number
}

/** 生成参数（长度 / 风格 / 读者 / 要点） */
export interface GenParams {
  length: 'short' | 'medium' | 'long'
  style: 'professional' | 'concise' | 'creative'
  audience: 'general' | 'technical' | 'beginner'
  outline: string
}

/** 生成过程状态 */
export interface GenState {
  active: boolean
  stages: GenStage[]
  partial: string
  progress: number
  interrupted: boolean
  completed: boolean
  startedAt: number
  elapsed: number
}

/** 默认生成参数 */
export const DEFAULT_PARAMS: GenParams = {
  length: 'medium',
  style: 'professional',
  audience: 'general',
  outline: '',
}

/** 阶段模板：说明文字均控制在 15 字以内 */
export const STAGE_TEMPLATE: Array<Pick<GenStage, 'key' | 'label' | 'desc'>> = [
  { key: 'parse', label: '需求解析', desc: '识别目标与约束' },
  { key: 'retrieve', label: '素材检索', desc: '匹配上下文素材' },
  { key: 'draft', label: '内容撰写', desc: '按参数组织正文' },
  { key: 'polish', label: '润色优化', desc: '统一风格与措辞' },
  { key: 'check', label: '格式校验', desc: '检查结构完整性' },
]

/** 创建初始阶段列表 */
export function createStages(): GenStage[] {
  return STAGE_TEMPLATE.map((item) => ({ ...item, status: 'idle', percent: 0 }))
}

/** 创建初始生成状态 */
export function createGenState(): GenState {
  return {
    active: false,
    stages: createStages(),
    partial: '',
    progress: 0,
    interrupted: false,
    completed: false,
    startedAt: 0,
    elapsed: 0,
  }
}

const LENGTH_OPTIONS: Array<{ value: GenParams['length']; label: string }> = [
  { value: 'short', label: '简短' },
  { value: 'medium', label: '适中' },
  { value: 'long', label: '详尽' },
]

const STYLE_OPTIONS: Array<{ value: GenParams['style']; label: string }> = [
  { value: 'professional', label: '专业' },
  { value: 'concise', label: '简洁' },
  { value: 'creative', label: '创意' },
]

const AUDIENCE_OPTIONS: Array<{ value: GenParams['audience']; label: string }> = [
  { value: 'general', label: '通用' },
  { value: 'technical', label: '技术' },
  { value: 'beginner', label: '入门' },
]

interface GenerationPanelProps {
  state: GenState
  params: GenParams
  collapsed: boolean
  onToggleCollapse: () => void
  onParamsChange: (patch: Partial<GenParams>) => void
  onInterrupt: () => void
  onCopy: () => void
  onResume: () => void
}

/** 阶段状态图标 */
function StageIcon({ status }: { status: GenStageStatus }) {
  if (status === 'running') return <Loader2 size={14} className="spin" />
  if (status === 'done') return <CheckCircle2 size={14} />
  if (status === 'error') return <XCircle size={14} />
  return <Circle size={14} />
}

/** 生成过程面板组件 */
export function GenerationPanel({
  state,
  params,
  collapsed,
  onToggleCollapse,
  onParamsChange,
  onInterrupt,
  onCopy,
  onResume,
}: GenerationPanelProps) {
  const partialRef = useRef<HTMLDivElement>(null)
  const currentStage = state.stages.find((stage) => stage.status === 'running')

  useEffect(() => {
    const element = partialRef.current
    if (element && state.active) element.scrollTop = element.scrollHeight
  }, [state.partial, state.active])

  return (
    <section className={cx('gen-panel', state.active && 'active', collapsed && 'collapsed')}>
      <div className="gen-head">
        <div className="gen-head-icon">
          <Wand2 size={15} />
        </div>
        <div className="gen-head-text">
          <h4>
            生成过程
            <span className={cx('gen-tag', state.interrupted ? 'warn' : state.completed ? 'ok' : 'run')}>
              {state.interrupted ? '已中断' : state.completed ? '已完成' : state.active ? '进行中' : '待开始'}
            </span>
          </h4>
          <p>
            {state.active
              ? `${currentStage?.label ?? '处理中'} · ${currentStage?.desc ?? '正在生成内容'}`
              : state.completed
                ? `耗时 ${(state.elapsed / 1000).toFixed(1)} 秒 · 已生成 ${state.partial.length} 字`
                : '发送消息后自动展开，可随时中断并保留已生成内容'}
          </p>
        </div>
        <div className="gen-head-actions">
          <button className="btn small ghost" onClick={onCopy} disabled={!state.partial}>
            <ClipboardCopy size={12} />
            复制
          </button>
          {state.active ? (
            <button className="btn small danger" onClick={onInterrupt}>
              <Pause size={12} />
              中断
            </button>
          ) : state.interrupted ? (
            <button className="btn small" onClick={onResume}>
              <Play size={12} />
              继续
            </button>
          ) : null}
          <button
            className="btn small ghost icon"
            onClick={onToggleCollapse}
            aria-label={collapsed ? '展开生成过程' : '收起生成过程'}
            title={collapsed ? '展开生成过程' : '收起生成过程'}
          >
            <ChevronDown size={14} className={collapsed ? '' : 'gen-chevron-open'} />
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="gen-progress">
            <div className="gen-progress-track">
              <div className="gen-progress-bar" style={{ width: `${state.progress}%` }} />
            </div>
            <span className="gen-progress-value">{Math.round(state.progress)}%</span>
          </div>

          <div className="gen-stages">
            {state.stages.map((stage, index) => (
              <div className={cx('gen-stage', stage.status)} key={stage.key}>
                <div className="gen-stage-top">
                  <span className="gen-stage-icon"><StageIcon status={stage.status} /></span>
                  <span className="gen-stage-label">{stage.label}</span>
                  <span className="gen-stage-percent">{Math.round(stage.percent)}%</span>
                </div>
                <div className="gen-stage-desc">
                  {stage.status === 'error' ? '已中断，保留当前结果' : stage.desc}
                </div>
                <div className="gen-stage-track">
                  <div className="gen-stage-bar" style={{ width: `${stage.percent}%` }} />
                </div>
                {index < state.stages.length - 1 && <span className="gen-stage-link" />}
              </div>
            ))}
          </div>

          {(state.partial || state.active) && (
            <div className="gen-partial-wrap">
              <div className="gen-partial-head">
                <span>中间内容</span>
                <span className="gen-partial-count">{state.partial.length} 字 · 自动滚动</span>
              </div>
              <div className="gen-partial" ref={partialRef}>
                {state.partial || '正在等待模型返回内容…'}
                {state.active && <span className="gen-caret" />}
              </div>
            </div>
          )}

          <div className="gen-params">
            <div className="gen-param-row">
              <span className="gen-param-label">篇幅</span>
              <div className="gen-seg">
                {LENGTH_OPTIONS.map((item) => (
                  <button
                    key={item.value}
                    className={cx(params.length === item.value && 'active')}
                    onClick={() => onParamsChange({ length: item.value })}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="gen-param-row">
              <span className="gen-param-label">风格</span>
              <div className="gen-seg">
                {STYLE_OPTIONS.map((item) => (
                  <button
                    key={item.value}
                    className={cx(params.style === item.value && 'active')}
                    onClick={() => onParamsChange({ style: item.value })}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="gen-param-row">
              <span className="gen-param-label">读者</span>
              <div className="gen-seg">
                {AUDIENCE_OPTIONS.map((item) => (
                  <button
                    key={item.value}
                    className={cx(params.audience === item.value && 'active')}
                    onClick={() => onParamsChange({ audience: item.value })}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="gen-param-outline">
              <span className="gen-param-label">要点锁定</span>
              <input
                className="input"
                value={params.outline}
                onChange={(event) => onParamsChange({ outline: event.target.value })}
                placeholder="可选：填写必须覆盖的要点，用顿号分隔"
                spellCheck={false}
              />
            </div>
            {state.active && <div className="gen-param-hint">参数调整后会立即应用到后续生成</div>}
          </div>
        </>
      )}
    </section>
  )
}
