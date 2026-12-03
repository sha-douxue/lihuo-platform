/** 平台自检视图：一键执行后端自检并展示结果 */
import { CheckCircle2, Play, ShieldCheck, XCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { runSelfTest } from '../api'
import type { SelfTestResult } from '../types'

/** 平台自检视图组件 */
export function SelfTestView() {
  const [result, setResult] = useState<SelfTestResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  /** 执行一次自检 */
  const run = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setResult(await runSelfTest())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void run()
  }, [run])

  return (
    <div className="fade-in">
      <div className="page-head">
        <div>
          <h1 className="page-title">
            平台 <span className="accent">自检</span>
          </h1>
          <p className="page-desc">
            覆盖工具目录、分类引用、静态资源、启动命令、运行时与主工具清单，用于验证平台完整性。
          </p>
        </div>
        <button className="btn primary" onClick={() => void run()} disabled={loading}>
          <Play size={14} fill="currentColor" />
          {loading ? '检测中…' : '重新自检'}
        </button>
      </div>

      {error && <div className="alert warn">{error}</div>}

      {loading && !result && (
        <div className="panel">
          <div className="agent-skeleton">
            <div className="skeleton-line" style={{ width: '32%' }} />
            <div className="skeleton-line tall" style={{ height: 62 }} />
            <div className="skeleton-line tall" />
            <div className="skeleton-line tall" />
            <div className="skeleton-line tall" />
          </div>
        </div>
      )}

      {result && (
        <>
          <div className="panel">
            <div className="section-title">
              <ShieldCheck size={16} style={{ color: result.ok ? 'var(--success)' : 'var(--warning)' }} />
              检测结果
              <span className="hint">{result.time}</span>
            </div>
            <div className="stat-grid">
              <div className="mini-stat">
                <div className="num" style={{ color: result.ok ? 'var(--success)' : 'var(--warning)' }}>
                  {result.passed}/{result.total}
                </div>
                <div className="lbl">通过项</div>
              </div>
              <div className="mini-stat">
                <div className="num" style={{ color: result.ok ? 'var(--success)' : 'var(--danger)' }}>
                  {result.ok ? '正常' : '需关注'}
                </div>
                <div className="lbl">整体状态</div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="section-title">检查明细</div>
            <div className="check-list">
              {result.checks.map((check) => (
                <div className="check-item" key={check.name}>
                  <span className="icon">
                    {check.ok ? (
                      <CheckCircle2 size={17} style={{ color: 'var(--success)' }} />
                    ) : (
                      <XCircle size={17} style={{ color: 'var(--danger)' }} />
                    )}
                  </span>
                  <div>
                    <div className="name">{check.name}</div>
                    <div className="detail">{check.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
