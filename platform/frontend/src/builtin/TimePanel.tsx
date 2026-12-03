/** 时间戳转换工作台 */
import { ArrowRight, Copy, Clock } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { copyText } from '../lib/format'

interface TimePanelProps {
  notify: (type: 'ok' | 'err' | 'info', text: string) => void
}

/** 把本地时间输入转换为可读字符串 */
function formatLocal(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 时间戳转换面板 */
export function TimePanel({ notify }: TimePanelProps) {
  const [now, setNow] = useState(() => Date.now())
  const [timestamp, setTimestamp] = useState(() => String(Math.floor(Date.now() / 1000)))
  const [datetime, setDatetime] = useState(() => {
    const date = new Date()
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  })

  useEffect(() => {
    /** 每秒刷新当前时间 */
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const parsed = useMemo(() => {
    const value = Number(timestamp.trim())
    if (!Number.isFinite(value) || value <= 0) return null
    const millis = timestamp.trim().length >= 13 ? value : value * 1000
    const date = new Date(millis)
    if (Number.isNaN(date.getTime())) return null
    return {
      local: formatLocal(date),
      utc: date.toUTCString(),
      iso: date.toISOString(),
      seconds: Math.floor(millis / 1000),
      millis,
    }
  }, [timestamp])

  /** 复制文本并提示 */
  const copy = async (text: string) => {
    const ok = await copyText(text)
    notify(ok ? 'ok' : 'err', ok ? '已复制' : '复制失败')
  }

  return (
    <div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="section-title">
          <Clock size={15} />
          当前时间
          <span className="hint">实时刷新</span>
        </div>
        <div className="stat-grid">
          <div className="mini-stat">
            <div className="num" style={{ fontSize: 17 }}>{Math.floor(now / 1000)}</div>
            <div className="lbl">Unix 秒级时间戳</div>
          </div>
          <div className="mini-stat">
            <div className="num" style={{ fontSize: 15 }}>{now}</div>
            <div className="lbl">毫秒级时间戳</div>
          </div>
          <div className="mini-stat" style={{ gridColumn: 'span 2' }}>
            <div className="num" style={{ fontSize: 15 }}>{formatLocal(new Date(now))}</div>
            <div className="lbl">本地时间</div>
          </div>
        </div>
        <div className="toolbar">
          <button className="btn small" onClick={() => setTimestamp(String(Math.floor(now / 1000)))}>
            填入当前秒级
          </button>
          <button className="btn small" onClick={() => setTimestamp(String(now))}>
            填入当前毫秒
          </button>
        </div>
      </div>

      <div className="workbench">
        <div className="field">
          <div className="field-head">
            <span>时间戳 → 日期时间</span>
            <span className="spacer" />
            <button className="btn small ghost" onClick={() => copy(parsed?.local ?? '')} disabled={!parsed}>
              <Copy size={12} />
            </button>
          </div>
          <input
            className="input"
            style={{ height: 40, fontFamily: 'var(--mono)' }}
            value={timestamp}
            onChange={(event) => setTimestamp(event.target.value)}
            placeholder="输入 10 位或 13 位时间戳…"
            spellCheck={false}
          />
          <div className="path-box" style={{ marginTop: 8 }}>
            {parsed ? (
              <>
                <div>本地时间：{parsed.local}</div>
                <div>UTC 时间：{parsed.utc}</div>
                <div>ISO 8601：{parsed.iso}</div>
                <div>秒 / 毫秒：{parsed.seconds} / {parsed.millis}</div>
              </>
            ) : (
              '请输入合法的时间戳'
            )}
          </div>
        </div>

        <div className="field">
          <div className="field-head">
            <span>日期时间 → 时间戳</span>
            <span className="spacer" />
            <ArrowRight size={13} style={{ color: 'var(--text-dim)' }} />
          </div>
          <input
            className="input"
            type="datetime-local"
            step={1}
            style={{ height: 40 }}
            value={datetime}
            onChange={(event) => setDatetime(event.target.value)}
          />
          <div className="path-box" style={{ marginTop: 8 }}>
            {(() => {
              const date = new Date(datetime)
              if (Number.isNaN(date.getTime())) return '请选择合法的日期时间'
              return (
                <>
                  <div>秒级时间戳：{Math.floor(date.getTime() / 1000)}</div>
                  <div>毫秒时间戳：{date.getTime()}</div>
                  <div>UTC 时间：{date.toUTCString()}</div>
                </>
              )
            })()}
          </div>
          <button
            className="btn small"
            onClick={() => {
              const date = new Date(datetime)
              if (Number.isNaN(date.getTime())) return
              setTimestamp(String(Math.floor(date.getTime() / 1000)))
            }}
          >
            同步到左侧时间戳
          </button>
        </div>
      </div>
    </div>
  )
}
