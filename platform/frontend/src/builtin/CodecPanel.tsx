/** 编码解码工作台 */
import { ArrowLeftRight, Copy, Eraser, Lock, Unlock } from 'lucide-react'
import { useState } from 'react'
import { CODEC_OPTIONS, transform } from '../lib/codec'
import type { CodecMode } from '../lib/codec'
import { copyText } from '../lib/format'

interface CodecPanelProps {
  notify: (type: 'ok' | 'err' | 'info', text: string) => void
}

/** 编码解码面板 */
export function CodecPanel({ notify }: CodecPanelProps) {
  const [mode, setMode] = useState<CodecMode>('base64')
  const [input, setInput] = useState('flag{hello_ctf}')
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')
  const [param, setParam] = useState(13)

  const option = CODEC_OPTIONS.find((item) => item.key === mode)

  /** 执行编码或解码 */
  const run = (decode: boolean) => {
    try {
      setOutput(transform(mode, input, decode, param))
      setError('')
    } catch (err) {
      setOutput('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  /** 切换算法并重置参数 */
  const changeMode = (next: CodecMode) => {
    setMode(next)
    setOutput('')
    setError('')
    setParam(next === 'fence' ? 3 : 13)
  }

  /** 复制输出结果 */
  const handleCopy = async () => {
    if (!output) return
    const ok = await copyText(output)
    notify(ok ? 'ok' : 'err', ok ? '结果已复制到剪贴板' : '复制失败，请手动选择复制')
  }

  return (
    <div>
      <div className="toolbar" style={{ marginTop: 0 }}>
        <select
          className="select"
          value={mode}
          onChange={(event) => changeMode(event.target.value as CodecMode)}
        >
          {CODEC_OPTIONS.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>

        {option?.param && (
          <>
            <span className="label-sm">{option.hint}</span>
            <input
              className="input"
              type="number"
              min={option.param === 'shift' ? 1 : 2}
              max={option.param === 'shift' ? 25 : 20}
              value={param}
              onChange={(event) => setParam(Number(event.target.value) || 0)}
              style={{ width: 80 }}
            />
          </>
        )}

        <span className="spacer" />
        <button className="btn primary" onClick={() => run(false)}>
          <Lock size={14} />
          编码
        </button>
        <button className="btn" onClick={() => run(true)}>
          <Unlock size={14} />
          解码
        </button>
      </div>

      <div className="workbench">
        <div className="field">
          <div className="field-head">
            <span>输入文本</span>
            <span className="spacer" />
            <button
              className="btn small ghost"
              onClick={() => {
                setInput('')
                setOutput('')
                setError('')
              }}
            >
              <Eraser size={13} />
              清空
            </button>
          </div>
          <textarea
            className="textarea"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="在此粘贴需要处理的内容…"
            spellCheck={false}
          />
        </div>

        <div className="field">
          <div className="field-head">
            <span>{error ? '处理失败' : '输出结果'}</span>
            <span className="spacer" />
            {output && (
              <button
                className="btn small ghost"
                onClick={() => {
                  setInput(output)
                  setOutput('')
                  setError('')
                }}
                title="把结果放回输入框"
              >
                <ArrowLeftRight size={13} />
                回填
              </button>
            )}
            <button className="btn small ghost" onClick={handleCopy} disabled={!output}>
              <Copy size={13} />
              复制
            </button>
          </div>
          <textarea
            className={`textarea output ${error ? 'error' : ''}`}
            value={error || output}
            readOnly
            placeholder="结果将显示在这里"
            spellCheck={false}
          />
        </div>
      </div>
    </div>
  )
}
