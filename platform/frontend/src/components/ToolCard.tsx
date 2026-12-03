/** 工具卡片：展示工具信息并提供快捷启动入口 */
import { FolderOpen, Play, Star, TriangleAlert } from 'lucide-react'
import type { CSSProperties, MouseEvent } from 'react'
import type { Category, Tool } from '../types'
import { KindIcon } from './CategoryIcon'
import { cx, formatSize, kindLabel } from '../lib/format'

interface ToolCardProps {
  tool: Tool
  category?: Category
  favorite: boolean
  launching: boolean
  /** 列表中的序号，用于生成错峰入场动画 */
  index?: number
  onOpen: (tool: Tool) => void
  onToggleFavorite: (id: string) => void
  onLaunch: (tool: Tool) => void
  onReveal: (tool: Tool) => void
}

/** 工具卡片组件 */
export function ToolCard({
  tool,
  category,
  favorite,
  launching,
  index = 0,
  onOpen,
  onToggleFavorite,
  onLaunch,
  onReveal,
}: ToolCardProps) {
  const color = category?.color ?? '#22d3ee'
  const style = {
    '--tool-color': color,
    animationDelay: `${Math.min(index, 14) * 22}ms`,
  } as CSSProperties

  /** 阻止按钮点击冒泡到卡片 */
  const stop = (event: MouseEvent) => event.stopPropagation()

  return (
    <article
      className={cx('tool-card', !tool.exists && 'missing')}
      style={style}
      onClick={() => onOpen(tool)}
      tabIndex={0}
      role="button"
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onOpen(tool)
      }}
    >
      <button
        className={cx('fav-btn', favorite && 'on')}
        onClick={(event) => {
          stop(event)
          onToggleFavorite(tool.id)
        }}
        title={favorite ? '取消收藏' : '加入收藏'}
        aria-label={favorite ? '取消收藏' : '加入收藏'}
      >
        <Star size={15} fill={favorite ? 'currentColor' : 'none'} />
      </button>

      <div className="tool-card-head">
        <div className="tool-icon">
          <KindIcon kind={tool.kind} size={19} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="tool-name">{tool.name}</div>
          <div className="tool-cat">
            {category?.name ?? '未分类'} · {kindLabel(tool.kind)} · {formatSize(tool.size)}
          </div>
        </div>
      </div>

      <p className="tool-desc">{tool.desc}</p>

      <div className="tool-tags">
        {tool.terminal && <span className="tag">终端</span>}
        {tool.needs.map((need) => (
          <span className="tag" key={need}>
            {need.toUpperCase()}
          </span>
        ))}
        {tool.tags.slice(0, 2).map((tag) => (
          <span className="tag" key={tag}>
            {tag}
          </span>
        ))}
      </div>

      <div className="tool-footer">
        {tool.exists ? (
          <span className="badge ok">可用</span>
        ) : (
          <span className="badge bad">
            <TriangleAlert size={11} /> 文件缺失
          </span>
        )}
        {tool.missingDeps.length > 0 && (
          <span className="badge warn">缺少 {tool.missingDeps.join('/')}</span>
        )}
        <span className="spacer" />
        <button
          className="btn small ghost icon"
          title="打开所在目录"
          aria-label="打开所在目录"
          onClick={(event) => {
            stop(event)
            onReveal(tool)
          }}
        >
          <FolderOpen size={15} />
        </button>
        <button
          className="btn small primary"
          title="立即启动"
          onClick={(event) => {
            stop(event)
            onLaunch(tool)
          }}
          disabled={!tool.launchable || launching}
        >
          <Play size={13} fill="currentColor" />
          {launching ? '启动中' : '启动'}
        </button>
      </div>
    </article>
  )
}
