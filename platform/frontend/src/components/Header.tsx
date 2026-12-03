/** 顶部栏：全局搜索、主题切换、环境状态与刷新操作 */
import { Check, Menu, Palette, RefreshCw, ScanSearch, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { THEMES } from '../themes'
import { cx } from '../lib/format'
import type { CatalogStats } from '../types'

interface HeaderProps {
  query: string
  onQueryChange: (value: string) => void
  onOpenMenu: () => void
  onRefresh: () => void
  onRescan: () => void
  refreshing: boolean
  rescanning: boolean
  envOk: boolean
  stats: CatalogStats | null
  theme: string
  onThemeChange: (theme: string) => void
}

/** 顶部栏组件 */
export function Header({
  query,
  onQueryChange,
  onOpenMenu,
  onRefresh,
  onRescan,
  refreshing,
  rescanning,
  envOk,
  stats,
  theme,
  onThemeChange,
}: HeaderProps) {
  const [themeOpen, setThemeOpen] = useState(false)
  const pickerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!themeOpen) return
    /** 点击菜单外部时关闭主题面板 */
    const handleClick = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setThemeOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [themeOpen])

  return (
    <header className="topbar">
      <button className="btn ghost icon menu-btn" onClick={onOpenMenu} aria-label="打开导航">
        <Menu size={19} />
      </button>

      <div className="search-box">
        <Search size={16} />
        <input
          id="global-search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索工具名称、说明、标签或路径…"
          autoComplete="off"
        />
        <span className="shortcut">Ctrl K</span>
      </div>

      <div className="topbar-actions">
        <div className={`env-pill ${envOk ? '' : 'warn'}`} title={envOk ? '运行环境已就绪' : '存在缺失的工具文件或运行时'}>
          <span className="dot" />
          <span>{envOk ? '环境就绪' : '环境待检查'}</span>
          <span>{stats ? `${stats.available}/${stats.total}` : ''}</span>
        </div>

        <div className="theme-picker" ref={pickerRef}>
          <button
            className="btn icon"
            onClick={() => setThemeOpen((value) => !value)}
            title="切换界面主题"
            aria-label="切换界面主题"
          >
            <Palette size={15} />
          </button>
          {themeOpen && (
            <div className="theme-menu">
              <div className="theme-menu-title">界面主题</div>
              {THEMES.map((item) => (
                <button
                  key={item.id}
                  className={cx('theme-option', item.id === theme && 'active')}
                  onClick={() => {
                    onThemeChange(item.id)
                    setThemeOpen(false)
                  }}
                >
                  <span
                    className="theme-swatch"
                    style={{
                      background: `linear-gradient(135deg, ${item.colors[0]} 0 45%, ${item.colors[1]} 45% 72%, ${item.colors[2]} 72%)`,
                    }}
                  />
                  <span>{item.name}</span>
                  {item.id === theme && <Check size={13} />}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          className="btn icon"
          onClick={onRefresh}
          disabled={refreshing}
          title="刷新工具目录"
          aria-label="刷新工具目录"
        >
          <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
        </button>
        <button
          className="btn"
          onClick={onRescan}
          disabled={rescanning}
          title="按主工具清单重新生成目录"
        >
          <ScanSearch size={15} />
          <span>{rescanning ? '重建中' : '重建清单'}</span>
        </button>
      </div>
    </header>
  )
}
