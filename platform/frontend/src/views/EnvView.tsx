/** 环境体检视图：运行时检测与工具可用性概览 */
import { CheckCircle2, Cpu, HardDrive, Info, RefreshCw, XCircle } from 'lucide-react'
import type { Catalog, EnvironmentInfo } from '../types'
import { formatUptime } from '../lib/format'

interface EnvViewProps {
  env: EnvironmentInfo | null
  catalog: Catalog | null
  loading: boolean
  onRefresh: () => void
}

/** 环境体检视图组件 */
export function EnvView({ env, catalog, loading, onRefresh }: EnvViewProps) {
  const missing = catalog?.tools.filter((tool) => !tool.exists) ?? []
  // 独立版未接入工具库时，清单中的所有工具都会显示缺失，此时改为展示接入引导
  const allMissing = Boolean(catalog && catalog.stats.total > 0 && missing.length === catalog.stats.total)

  return (
    <div className="fade-in">
      <div className="page-head">
        <div>
          <h1 className="page-title">
            环境 <span className="accent">体检</span>
          </h1>
          <p className="page-desc">
            检查平台依赖的运行时与工具文件状态。绿色表示可直接使用，灰色表示可选的运行时未内置，红色表示需要补齐文件。
          </p>
        </div>
        <button className="btn" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
          重新检测
        </button>
      </div>

      {env && (
        <div className="panel">
          <div className="section-title">
            <HardDrive size={15} />
            平台信息
          </div>
          <div className="detail-row">
            <span className="label">操作系统</span>
            <span className="value">{env.os.name} · {env.os.arch}</span>
          </div>
          <div className="detail-row">
            <span className="label">工具根目录</span>
            <span className="value mono">{env.os.root}</span>
          </div>
          <div className="detail-row">
            <span className="label">服务端口</span>
            <span className="value">{env.server.port}</span>
          </div>
          <div className="detail-row">
            <span className="label">运行时长</span>
            <span className="value">{formatUptime(env.server.uptime)}</span>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="section-title">
          <Cpu size={15} />
          运行时检测
          <span className="hint">平台优先使用内置运行时</span>
        </div>
        <div className="env-grid">
          {(env?.runtimes ?? []).map((runtime) => {
            // 独立版未内置的脚本运行时属于可选依赖，不再显示为红色缺失
            const optionalMissing = !runtime.found && runtime.optional
            return (
              <div className="env-card" key={runtime.key}>
                <div className="env-card-head">
                  {runtime.found ? (
                    <CheckCircle2 size={17} style={{ color: 'var(--success)' }} />
                  ) : optionalMissing ? (
                    <Info size={17} style={{ color: 'var(--text-soft)' }} />
                  ) : (
                    <XCircle size={17} style={{ color: 'var(--danger)' }} />
                  )}
                  <h4>{runtime.name}</h4>
                  <span
                    className={`badge ${runtime.found ? 'ok' : optionalMissing ? 'neutral' : 'bad'}`}
                    style={{ marginLeft: 'auto' }}
                  >
                    {runtime.found ? (runtime.bundled ? '内置' : '系统') : optionalMissing ? '可选' : '缺失'}
                  </span>
                </div>
                <div className="env-meta">
                  <div>版本：{runtime.version || '—'}</div>
                  <div>路径：{runtime.path || (optionalMissing ? '未内置（可选）' : '未检测到')}</div>
                  <div style={{ marginTop: 4 }}>{runtime.desc}</div>
                  {optionalMissing && (
                    <div style={{ marginTop: 4, color: 'var(--text-soft)' }}>
                      独立版未内置，安装外部运行时后会自动识别。
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="panel">
        <div className="section-title">
          工具可用性
          <span className="hint">
            可启动 {catalog?.stats.available ?? 0} / {catalog?.stats.total ?? 0}
          </span>
        </div>
        <div className="stat-grid">
          <div className="mini-stat">
            <div className="num">{catalog?.stats.total ?? 0}</div>
            <div className="lbl">工具总数</div>
          </div>
          <div className="mini-stat">
            <div className="num" style={{ color: 'var(--success)' }}>{catalog?.stats.available ?? 0}</div>
            <div className="lbl">可直接启动</div>
          </div>
          <div className="mini-stat">
            <div className="num" style={{ color: missing.length && !allMissing ? 'var(--danger)' : 'var(--text-soft)' }}>
              {catalog?.stats.missing ?? 0}
            </div>
            <div className="lbl">文件缺失</div>
          </div>
          <div className="mini-stat">
            <div className="num">{catalog?.stats.categories ?? 0}</div>
            <div className="lbl">工具分类</div>
          </div>
        </div>

        {missing.length === 0 ? (
          <div className="alert info" style={{ marginTop: 14 }}>
            所有工具文件均已就绪。
          </div>
        ) : allMissing ? (
          <div className="alert info" style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>尚未接入工具库</div>
            <div>
              当前工具根目录下未找到工具文件。若你已有工具库，请将 Lihuo 放到工具库根目录，
              或设置环境变量 LIHUO_ROOT 后重启。
            </div>
          </div>
        ) : (
          <div className="alert warn" style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>以下工具主程序缺失：</div>
            {missing.map((tool) => (
              <div key={tool.id}>· {tool.name}（{tool.path}）</div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
