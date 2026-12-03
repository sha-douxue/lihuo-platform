/** 应用入口：状态管理、视图路由与全局交互 */
import {
  Bot,
  Compass,
  HelpCircle,
  History,
  LayoutGrid,
  RefreshCw,
  SearchX,
  Star,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchCatalog, fetchEnvironment, launchTool, rescanTools, revealTool } from './api'
import { BuiltinView } from './views/BuiltinView'
import type { BuiltinTab } from './views/BuiltinView'
import { AgentView } from './views/AgentView'
import { EnvView } from './views/EnvView'
import { HelpView } from './views/HelpView'
import { SelfTestView } from './views/SelfTestView'
import { EmptyState } from './components/EmptyState'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { ToastStack } from './components/Toast'
import type { ToastItem } from './components/Toast'
import { ToolDrawer } from './components/ToolDrawer'
import { ToolsGrid } from './components/ToolsGrid'
import { cx } from './lib/format'
import { DEFAULT_THEME, THEMES } from './themes'
import type { Catalog, EnvironmentInfo, Tool, ViewKey } from './types'

const FAVORITE_KEY = 'ctf-toolbox-favorites'
const RECENT_KEY = 'ctf-toolbox-recent'
const THEME_KEY = 'ctf-toolbox-theme'
const GUIDE_KEY = 'lihuo-guide-dismissed'

/** 从 localStorage 读取 JSON 数据 */
function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** 应用主组件 */
export default function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [env, setEnv] = useState<EnvironmentInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [rescanning, setRescanning] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<ViewKey>('tools')
  const [activeCategory, setActiveCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Tool | null>(null)
  const [favorites, setFavorites] = useState<string[]>(() => readStored(FAVORITE_KEY, []))
  const [recent, setRecent] = useState<string[]>(() => readStored(RECENT_KEY, []))
  const [launchingId, setLaunchingId] = useState<string | null>(null)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [navOpen, setNavOpen] = useState(false)
  const [builtinTab, setBuiltinTab] = useState<BuiltinTab>('codec')
  const [showGuide, setShowGuide] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(GUIDE_KEY) !== '1'
    } catch {
      return true
    }
  })
  const [theme, setTheme] = useState<string>(() => {
    const stored = window.localStorage.getItem(THEME_KEY)
    return stored && THEMES.some((item) => item.id === stored) ? stored : DEFAULT_THEME
  })

  /** 应用并持久化主题 */
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem(THEME_KEY, theme)
    } catch {
      // 隐私模式下写入失败时仅保留当前会话主题
    }
  }, [theme])

  /** 弹出全局提示 */
  const notify = useCallback((type: 'ok' | 'err' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000)
    setToasts((items) => [...items, { id, type, text }])
    window.setTimeout(() => {
      setToasts((items) => items.filter((item) => item.id !== id))
    }, 3600)
  }, [])

  /** 加载工具目录与环境信息 */
  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const [nextCatalog, nextEnv] = await Promise.all([fetchCatalog(), fetchEnvironment()])
      setCatalog(nextCatalog)
      setEnv(nextEnv)
      setSelected((current) =>
        current ? nextCatalog.tools.find((tool) => tool.id === current.id) ?? null : null,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法连接到平台后端')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITE_KEY, JSON.stringify(favorites))
    } catch {
      // 忽略存储不可用的情况
    }
  }, [favorites])

  useEffect(() => {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
    } catch {
      // 忽略存储不可用的情况
    }
  }, [recent])

  useEffect(() => {
    /** 注册 Ctrl+K 聚焦搜索 */
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        document.getElementById('global-search')?.focus()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  /** 切换收藏状态 */
  const toggleFavorite = useCallback((id: string) => {
    setFavorites((items) =>
      items.includes(id) ? items.filter((item) => item !== id) : [...items, id],
    )
  }, [])

  /** 记录最近使用 */
  const pushRecent = useCallback((id: string) => {
    setRecent((items) => [id, ...items.filter((item) => item !== id)].slice(0, 16))
  }, [])

  /** 启动工具 */
  const handleLaunch = useCallback(
    async (tool: Tool) => {
      if (!tool.exists) {
        notify('err', `「${tool.name}」主程序文件缺失，无法启动`)
        return
      }
      if (tool.missingDeps.length > 0) {
        notify('err', `缺少运行时：${tool.missingDeps.join('、')}`)
        return
      }
      setLaunchingId(tool.id)
      try {
        const result = await launchTool(tool.id)
        if (result.ok) {
          notify('ok', result.message)
          pushRecent(tool.id)
        } else {
          notify('err', result.message)
        }
      } catch (err) {
        notify('err', err instanceof Error ? err.message : '启动失败')
      } finally {
        setLaunchingId(null)
      }
    },
    [notify, pushRecent],
  )

  /** 在资源管理器中定位工具 */
  const handleReveal = useCallback(
    async (tool: Tool) => {
      try {
        const result = await revealTool(tool.id)
        notify(result.ok ? 'ok' : 'err', result.message)
      } catch (err) {
        notify('err', err instanceof Error ? err.message : '打开目录失败')
      }
    },
    [notify],
  )

  /** 刷新工具目录与环境信息 */
  const handleRefresh = async () => {
    setRefreshing(true)
    await loadData(true)
    setRefreshing(false)
    notify('info', '工具目录已刷新')
  }

  /** 重建主工具清单 */
  const handleRescan = async () => {
    setRescanning(true)
    try {
      const result = await rescanTools()
      await loadData(true)
      notify(result.ok ? 'ok' : 'err', result.message)
    } catch (err) {
      notify('err', err instanceof Error ? err.message : '重建失败')
    } finally {
      setRescanning(false)
    }
  }

  /** 切换主视图 */
  const navigate = (next: ViewKey) => {
    setView(next)
    setNavOpen(false)
  }

  /** 从 AI 助手等页面联动打开指定内置工具 */
  const openBuiltinTool = useCallback((tab: BuiltinTab) => {
    setBuiltinTab(tab)
    setView('builtin')
    setNavOpen(false)
  }, [])

  /** 关闭新手引导并持久化状态 */
  const dismissGuide = useCallback(() => {
    setShowGuide(false)
    try {
      window.localStorage.setItem(GUIDE_KEY, '1')
    } catch {
      // 隐私模式下写入失败不影响当前会话
    }
  }, [])

  /** 选择分类并回到工具库 */
  const selectCategory = (id: string) => {
    setActiveCategory(id)
    setView('tools')
    setNavOpen(false)
  }

  const categoryMap = useMemo(
    () => new Map((catalog?.categories ?? []).map((category) => [category.id, category])),
    [catalog],
  )

  /** 根据当前视图、分类与搜索词筛选工具 */
  const filteredTools = useMemo(() => {
    if (!catalog) return []
    let list: Tool[]
    if (view === 'favorites') {
      list = catalog.tools.filter((tool) => favorites.includes(tool.id))
    } else if (view === 'recent') {
      list = recent
        .map((id) => catalog.tools.find((tool) => tool.id === id))
        .filter((tool): tool is Tool => Boolean(tool))
    } else {
      list = catalog.tools
    }

    if (view === 'tools' && activeCategory !== 'all') {
      list = list.filter((tool) => tool.category === activeCategory)
    }

    const keyword = query.trim().toLowerCase()
    if (keyword) {
      list = list.filter((tool) => {
        const category = categoryMap.get(tool.category)?.name ?? ''
        return [tool.name, tool.desc, tool.path, tool.tags.join(' '), category]
          .join(' ')
          .toLowerCase()
          .includes(keyword)
      })
    }
    return list
  }, [catalog, view, favorites, recent, activeCategory, query, categoryMap])

  const currentCategory = activeCategory !== 'all' ? categoryMap.get(activeCategory) : undefined

  /** 渲染工具库页面头部 */
  const renderHead = () => {
    if (view === 'favorites') {
      return (
        <div className="page-head">
          <div>
            <h1 className="page-title">
              我的 <span className="accent">收藏</span>
            </h1>
            <p className="page-desc">常用工具集中管理，收藏记录保存在浏览器本地。</p>
          </div>
          <div className="stat-row">
            <span className="stat-chip">已收藏 <b>{filteredTools.length}</b></span>
          </div>
        </div>
      )
    }
    if (view === 'recent') {
      return (
        <div className="page-head">
          <div>
            <h1 className="page-title">
              最近 <span className="accent">使用</span>
            </h1>
            <p className="page-desc">按启动时间倒序排列，最多保留 16 条记录。</p>
          </div>
          <div className="stat-row">
            <span className="stat-chip">记录 <b>{filteredTools.length}</b> 条</span>
          </div>
        </div>
      )
    }
    return (
      <div className="page-head">
        <div>
          <h1 className="page-title">
            {currentCategory ? currentCategory.name : <>统一 <span className="accent">工具库</span></>}
          </h1>
          <p className="page-desc">
            {currentCategory?.desc ?? catalog?.root ?? '正在读取工具目录…'}
          </p>
        </div>
        <div className="stat-row">
          <span className="stat-chip">总计 <b>{catalog?.stats.total ?? 0}</b></span>
          <span className="stat-chip">可用 <b>{catalog?.stats.available ?? 0}</b></span>
          <span className="stat-chip">分类 <b>{catalog?.stats.categories ?? 0}</b></span>
          {query && <span className="stat-chip">匹配 <b>{filteredTools.length}</b></span>}
        </div>
      </div>
    )
  }

  /** 渲染工具库主体 */
  const renderToolsPage = () => {
    if (loading) {
      return (
        <div className="skeleton-grid">
          {Array.from({ length: 12 }, (_, index) => (
            <div className="skeleton" key={index} />
          ))}
        </div>
      )
    }

    return (
      <>
        {renderHead()}

        {view === 'tools' && !query && activeCategory === 'all' && showGuide && (
          <div className="guide-card">
            <div className="guide-head">
              <div className="guide-icon"><Compass size={16} /></div>
              <div>
                <h3>欢迎使用离火</h3>
                <p>三步上手：找工具、用内置工具、连接 AI 助手。</p>
              </div>
              <button className="btn small ghost guide-close" onClick={dismissGuide} aria-label="关闭新手引导">
                <X size={14} />
              </button>
            </div>
            <div className="guide-steps">
              <div className="guide-step">
                <div className="guide-step-index">STEP 01</div>
                <div className="guide-step-title">浏览与搜索</div>
                <div className="guide-step-desc">左侧按分类筛选，或在顶部搜索框用 Ctrl + K 快速定位工具。</div>
              </div>
              <div className="guide-step">
                <div className="guide-step-index">STEP 02</div>
                <div className="guide-step-title">内置工具</div>
                <div className="guide-step-desc">编码、哈希、进制、文本与时间戳均在浏览器本地计算，不上传数据。</div>
              </div>
              <div className="guide-step">
                <div className="guide-step-index">STEP 03</div>
                <div className="guide-step-title">AI 助手</div>
                <div className="guide-step-desc">配置模型后即可对话，并可用快捷指令一键调用内置工具。</div>
              </div>
            </div>
            <div className="guide-actions">
              <button className="btn small primary" onClick={dismissGuide}>开始使用</button>
              <button className="btn small ghost" onClick={() => { dismissGuide(); navigate('help') }}>
                <HelpCircle size={13} />
                查看帮助
              </button>
              <button className="btn small ghost" onClick={() => { dismissGuide(); navigate('agent') }}>
                <Bot size={13} />
                打开 AI 助手
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="alert warn" style={{ marginBottom: 16 }}>
            <TriangleAlert size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
            {error}
            <button className="btn small ghost" style={{ marginLeft: 10 }} onClick={() => void loadData()}>
              <RefreshCw size={12} /> 重试
            </button>
          </div>
        )}

        {filteredTools.length === 0 ? (
          <EmptyState
            icon={view === 'favorites' ? Star : view === 'recent' ? History : SearchX}
            title={
              query
                ? '没有匹配的工具'
                : view === 'favorites'
                  ? '还没有收藏任何工具'
                  : view === 'recent'
                    ? '还没有启动记录'
                    : '当前分类暂无工具'
            }
            desc={
              query
                ? `没有找到包含「${query}」的工具，试试更短的关键词或切换分类。`
                : view === 'favorites'
                  ? '在工具卡片右上角点击星标即可加入收藏。'
                  : view === 'recent'
                    ? '启动任意工具后，记录会自动出现在这里。'
                    : '尝试切换其他分类，或点击顶部「重建清单」刷新主工具目录。'
            }
            action={
              (view === 'favorites' || view === 'recent' || query) ? (
                <button
                  className="btn"
                  onClick={() => {
                    setQuery('')
                    setActiveCategory('all')
                    setView('tools')
                  }}
                >
                  <LayoutGrid size={14} />
                  浏览全部工具
                </button>
              ) : undefined
            }
          />
        ) : (
          <ToolsGrid
            tools={filteredTools}
            categories={catalog?.categories ?? []}
            favorites={favorites}
            launchingId={launchingId}
            onOpen={setSelected}
            onLaunch={handleLaunch}
            onReveal={handleReveal}
            onToggleFavorite={toggleFavorite}
          />
        )}
      </>
    )
  }

  const isToolsView = view === 'tools' || view === 'favorites' || view === 'recent'

  return (
    <div className="app-shell">
      <Sidebar
        view={view}
        activeCategory={activeCategory}
        categories={catalog?.categories ?? []}
        stats={catalog?.stats ?? null}
        favoritesCount={favorites.length}
        recentCount={recent.length}
        open={navOpen}
        onNavigate={navigate}
        onSelectCategory={selectCategory}
        onClose={() => setNavOpen(false)}
      />

      <div className={cx('mobile-mask', navOpen && 'show')} onClick={() => setNavOpen(false)} />

      <div className="main-area">
        <Header
          query={query}
          onQueryChange={setQuery}
          onOpenMenu={() => setNavOpen(true)}
          onRefresh={() => void handleRefresh()}
          onRescan={() => void handleRescan()}
          refreshing={refreshing}
          rescanning={rescanning}
          envOk={Boolean(catalog && catalog.stats.missing === 0)}
          stats={catalog?.stats ?? null}
          theme={theme}
          onThemeChange={setTheme}
        />

        <main className="content">
          {isToolsView && renderToolsPage()}
          {view === 'builtin' && <BuiltinView notify={notify} initialTab={builtinTab} />}
          {view === 'agent' && <AgentView notify={notify} onOpenTool={openBuiltinTool} />}
          {view === 'env' && (
            <EnvView
              env={env}
              catalog={catalog}
              loading={loading}
              onRefresh={() => void loadData()}
            />
          )}
          {view === 'selftest' && <SelfTestView />}
          {view === 'help' && <HelpView />}
        </main>
      </div>

      {selected && (
        <ToolDrawer
          tool={selected}
          category={categoryMap.get(selected.category)}
          favorite={favorites.includes(selected.id)}
          launching={launchingId === selected.id}
          onClose={() => setSelected(null)}
          onLaunch={handleLaunch}
          onReveal={handleReveal}
          onToggleFavorite={toggleFavorite}
        />
      )}

      <ToastStack
        items={toasts}
        onDismiss={(id) => setToasts((items) => items.filter((item) => item.id !== id))}
      />
    </div>
  )
}
