/** 工具详情抽屉：展示完整元信息并提供启动与定位操作 */
import { Copy, FolderOpen, Play, Star, TriangleAlert, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Category, Tool } from '../types'
import { KindIcon } from './CategoryIcon'
import { copyText, cx, formatSize, kindLabel } from '../lib/format'

interface ToolDrawerProps {
  tool: Tool
  category?: Category
  favorite: boolean
  launching: boolean
  onClose: () => void
  onLaunch: (tool: Tool) => void
  onReveal: (tool: Tool) => void
  onToggleFavorite: (id: string) => void
}

/** 工具详情抽屉组件 */
export function ToolDrawer({
  tool,
  category,
  favorite,
  launching,
  onClose,
  onLaunch,
  onReveal,
  onToggleFavorite,
}: ToolDrawerProps) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    /** 支持 Esc 关闭抽屉 */
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  /** 复制工具路径 */
  const handleCopy = async () => {
    const ok = await copyText(tool.absPath)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    }
  }

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={tool.name}>
        <div className="drawer-head">
          <div
            className="tool-icon"
            style={{ '--tool-color': category?.color ?? '#22d3ee', width: 42, height: 42 } as CSSProperties}
          >
            <KindIcon kind={tool.kind} size={21} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{tool.name}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 4 }}>
              {category?.name ?? '未分类'} · {kindLabel(tool.kind)}
            </div>
          </div>
          <button className="btn ghost icon drawer-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-soft)', lineHeight: 1.75 }}>
            {tool.desc}
          </p>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
            {tool.exists ? (
              <span className="badge ok">文件可用</span>
            ) : (
              <span className="badge bad">
                <TriangleAlert size={11} /> 文件缺失
              </span>
            )}
            {tool.terminal && <span className="badge accent">独立终端运行</span>}
            {tool.needs.map((need) => (
              <span className="badge neutral" key={need}>
                依赖 {need.toUpperCase()}
              </span>
            ))}
          </div>

          <div className="detail-row">
            <span className="label">分类</span>
            <span className="value">{category?.name ?? '未分类'}</span>
          </div>
          <div className="detail-row">
            <span className="label">启动方式</span>
            <span className="value">
              {kindLabel(tool.kind)}
              {tool.terminal ? ' · 独立终端窗口' : ' · 后台启动'}
            </span>
          </div>
          <div className="detail-row">
            <span className="label">文件大小</span>
            <span className="value">{formatSize(tool.size)}</span>
          </div>
          <div className="detail-row">
            <span className="label">标签</span>
            <span className="value">
              {tool.tags.length > 0 ? tool.tags.join('、') : '无'}
            </span>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="field-head" style={{ marginBottom: 8 }}>
              <span>文件路径</span>
              <span className="spacer" />
              <button className="btn small ghost" onClick={handleCopy}>
                <Copy size={13} />
                {copied ? '已复制' : '复制'}
              </button>
            </div>
            <div className="path-box">{tool.absPath}</div>
          </div>

          {!tool.exists && (
            <div className="alert warn">
              该工具的主程序文件当前不存在，可能被安全软件隔离或解压不完整。
              请将文件放回上述路径后点击顶部的「刷新」按钮。
            </div>
          )}
          {tool.missingDeps.length > 0 && (
            <div className="alert warn">
              缺少运行时：{tool.missingDeps.join('、')}。请前往「环境体检」查看检测结果与修复建议。
            </div>
          )}
          {tool.terminal && (
            <div className="alert info">
              该工具需要在终端中交互，平台会打开独立的 PowerShell 窗口运行，命令执行完成后窗口会保留。
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 22 }}>
            <button
              className={cx('btn primary')}
              style={{ flex: 1 }}
              onClick={() => onLaunch(tool)}
              disabled={!tool.launchable || launching}
            >
              <Play size={15} fill="currentColor" />
              {launching ? '正在启动…' : '启动工具'}
            </button>
            <button className="btn" onClick={() => onReveal(tool)} disabled={!tool.exists}>
              <FolderOpen size={15} />
              打开目录
            </button>
            <button
              className={cx('btn icon', favorite && 'favorite-active')}
              onClick={() => onToggleFavorite(tool.id)}
              title={favorite ? '取消收藏' : '加入收藏'}
              aria-label={favorite ? '取消收藏' : '加入收藏'}
            >
              <Star size={15} fill={favorite ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
