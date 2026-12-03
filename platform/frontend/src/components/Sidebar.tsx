/** 左侧导航：视图切换与工具分类筛选 */
import {
  Activity,
  Bot,
  Flame,
  HelpCircle,
  History,
  LayoutGrid,
  ShieldCheck,
  Star,
  Wrench,
  X,
} from 'lucide-react'
import type { Category, CatalogStats, ViewKey } from '../types'
import { CategoryIcon } from './CategoryIcon'
import { cx } from '../lib/format'

interface SidebarProps {
  view: ViewKey
  activeCategory: string
  categories: Category[]
  stats: CatalogStats | null
  favoritesCount: number
  recentCount: number
  open: boolean
  onNavigate: (view: ViewKey) => void
  onSelectCategory: (id: string) => void
  onClose: () => void
}

const NAV_ITEMS: Array<{ key: ViewKey; label: string; icon: typeof LayoutGrid }> = [
  { key: 'tools', label: '全部工具', icon: LayoutGrid },
  { key: 'favorites', label: '我的收藏', icon: Star },
  { key: 'recent', label: '最近使用', icon: History },
  { key: 'builtin', label: '内置工具', icon: Wrench },
  { key: 'agent', label: 'AI 助手', icon: Bot },
  { key: 'env', label: '环境体检', icon: Activity },
  { key: 'selftest', label: '平台自检', icon: ShieldCheck },
  { key: 'help', label: '使用帮助', icon: HelpCircle },
]

/** 侧边栏组件 */
export function Sidebar({
  view,
  activeCategory,
  categories,
  stats,
  favoritesCount,
  recentCount,
  open,
  onNavigate,
  onSelectCategory,
  onClose,
}: SidebarProps) {
  /** 计算导航项的计数徽标 */
  const navCount = (key: ViewKey): number | null => {
    if (key === 'tools') return stats?.total ?? null
    if (key === 'favorites') return favoritesCount || null
    if (key === 'recent') return recentCount || null
    return null
  }

  return (
    <aside className={cx('sidebar', open && 'open')}>
      <div className="brand">
        <div className="brand-logo">
          <Flame size={23} strokeWidth={2.2} />
        </div>
        <div>
          <div className="brand-title">离火</div>
          <div className="brand-sub">Lihuo Workspace</div>
        </div>
        <button
          className="btn ghost icon menu-btn"
          onClick={onClose}
          aria-label="关闭导航"
          style={{ marginLeft: 'auto' }}
        >
          <X size={17} />
        </button>
      </div>

      <div className="sidebar-scroll">
        <div className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const count = navCount(item.key)
            return (
              <button
                key={item.key}
                className={cx('nav-item', view === item.key && 'active')}
                onClick={() => onNavigate(item.key)}
              >
                <Icon size={16} />
                <span>{item.label}</span>
                {count !== null && <span className="count">{count}</span>}
              </button>
            )
          })}
        </div>

        <div className="nav-group-title">工具分类</div>
        <div className="nav-list">
          <button
            className={cx('nav-item', view === 'tools' && activeCategory === 'all' && 'active')}
            onClick={() => onSelectCategory('all')}
          >
            <span
              className="dot"
              style={{ background: '#22d3ee', boxShadow: '0 0 10px #22d3ee' }}
            />
            <span>全部分类</span>
            <span className="count">{stats?.total ?? 0}</span>
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              className={cx('nav-item', view === 'tools' && activeCategory === category.id && 'active')}
              onClick={() => onSelectCategory(category.id)}
              title={category.desc}
            >
              <span
                className="dot"
                style={{ background: category.color, boxShadow: `0 0 9px ${category.color}` }}
              />
              <CategoryIcon name={category.icon} size={15} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {category.name}
              </span>
              <span className="count">{category.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="sidebar-footer">
        <div>
          可启动 <b>{stats?.available ?? 0}</b> / {stats?.total ?? 0} 个工具
        </div>
        <div>
          缺失 <b>{stats?.missing ?? 0}</b> 个 · 分类 <b>{stats?.categories ?? 0}</b> 个
        </div>
        <div style={{ marginTop: 4 }}>
          快捷键 <b>Ctrl + K</b> 搜索
        </div>
      </div>
    </aside>
  )
}
