/** 内置工具视图：编码解码、哈希、进制、文本与时间戳 */
import { Binary, Clock, FileDigit, Hash, Type } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BasePanel } from '../builtin/BasePanel'
import { CodecPanel } from '../builtin/CodecPanel'
import { HashPanel } from '../builtin/HashPanel'
import { TextPanel } from '../builtin/TextPanel'
import { TimePanel } from '../builtin/TimePanel'

interface BuiltinViewProps {
  notify: (type: 'ok' | 'err' | 'info', text: string) => void
  /** 外部（如 AI 助手）联动打开指定标签 */
  initialTab?: BuiltinTab
}

const TABS = [
  { key: 'codec', label: '编码解码', icon: Binary },
  { key: 'hash', label: '哈希计算', icon: Hash },
  { key: 'base', label: '进制转换', icon: FileDigit },
  { key: 'text', label: '文本分析', icon: Type },
  { key: 'time', label: '时间戳', icon: Clock },
] as const

export type BuiltinTab = (typeof TABS)[number]['key']

/** 内置工具视图组件 */
export function BuiltinView({ notify, initialTab = 'codec' }: BuiltinViewProps) {
  const [tab, setTab] = useState<BuiltinTab>(initialTab)

  /** 外部联动切换时同步当前标签 */
  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  return (
    <div className="fade-in">
      <div className="page-head">
        <div>
          <h1 className="page-title">
            内置 <span className="accent">在线工具</span>
          </h1>
          <p className="page-desc">
            无需启动外部程序，常用编解码、哈希、进制、文本与时间转换直接在浏览器本地完成。
          </p>
        </div>
        <div className="stat-row">
          <span className="stat-chip">全部本地计算</span>
          <span className="stat-chip">不上传任何数据</span>
        </div>
      </div>

      <div className="segmented tabs-sticky">
        {TABS.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.key}
              className={tab === item.key ? 'active' : ''}
              onClick={() => setTab(item.key)}
            >
              <Icon size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="panel tab-panel" style={{ marginTop: 16 }} key={tab}>
        {tab === 'codec' && <CodecPanel notify={notify} />}
        {tab === 'hash' && <HashPanel notify={notify} />}
        {tab === 'base' && <BasePanel notify={notify} />}
        {tab === 'text' && <TextPanel notify={notify} />}
        {tab === 'time' && <TimePanel notify={notify} />}
      </div>
    </div>
  )
}
