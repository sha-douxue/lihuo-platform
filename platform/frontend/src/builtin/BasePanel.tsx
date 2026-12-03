/** 进制转换工作台：常用进制联动与任意进制转换 */
import { Copy, Eraser } from 'lucide-react'
import { useState } from 'react'
import { copyText } from '../lib/format'

interface BasePanelProps {
  notify: (type: 'ok' | 'err' | 'info', text: string) => void
}

interface BaseValues {
  bin: string
  oct: string
  dec: string
  hex: string
}

const EMPTY: BaseValues = { bin: '', oct: '', dec: '', hex: '' }
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'

/** 按任意进制解析字符串为 BigInt，失败返回 null */
function parseBase(input: string, base: number): bigint | null {
  const clean = input.trim().toLowerCase()
  if (!clean) return null
  let value = 0n
  const radix = BigInt(base)
  for (const char of clean) {
    const digit = DIGITS.indexOf(char)
    if (digit < 0 || digit >= base) return null
    value = value * radix + BigInt(digit)
  }
  return value
}

/** 把 BigInt 转换为任意进制字符串 */
function toBase(value: bigint, base: number): string {
  if (value === 0n) return '0'
  let current = value
  const radix = BigInt(base)
  let output = ''
  while (current > 0n) {
    const digit = Number(current % radix)
    output = DIGITS[digit] + output
    current /= radix
  }
  return output
}

/** 进制转换面板 */
export function BasePanel({ notify }: BasePanelProps) {
  const [values, setValues] = useState<BaseValues>(EMPTY)
  const [fromBase, setFromBase] = useState(2)
  const [toBaseValue, setToBaseValue] = useState(36)
  const [customInput, setCustomInput] = useState('')
  const [customOutput, setCustomOutput] = useState('')
  const [error, setError] = useState('')

  /** 更新某个进制输入并联动其余进制 */
  const update = (field: keyof BaseValues, raw: string) => {
    if (!raw.trim()) {
      setValues(EMPTY)
      return
    }
    const map: Record<keyof BaseValues, number> = { bin: 2, oct: 8, dec: 10, hex: 16 }
    const parsed = parseBase(raw, map[field])
    if (parsed === null) {
      setValues({ ...EMPTY, [field]: raw })
      return
    }
    setValues({
      bin: toBase(parsed, 2),
      oct: toBase(parsed, 8),
      dec: toBase(parsed, 10),
      hex: toBase(parsed, 16),
    })
  }

  /** 执行任意进制转换 */
  const convertCustom = (input: string) => {
    setCustomInput(input)
    const parsed = parseBase(input, fromBase)
    if (parsed === null) {
      setCustomOutput(input ? '输入不符合当前进制' : '')
      setError(input ? '输入包含非法字符或超出进制范围' : '')
      return
    }
    setError('')
    setCustomOutput(toBase(parsed, toBaseValue).toUpperCase())
  }

  /** 复制文本 */
  const copy = async (text: string) => {
    if (!text) return
    const ok = await copyText(text)
    notify(ok ? 'ok' : 'err', ok ? '已复制' : '复制失败')
  }

  const fields: Array<{ key: keyof BaseValues; label: string }> = [
    { key: 'bin', label: '二进制 BIN' },
    { key: 'oct', label: '八进制 OCT' },
    { key: 'dec', label: '十进制 DEC' },
    { key: 'hex', label: '十六进制 HEX' },
  ]

  return (
    <div>
      <div className="workbench" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 0 }}>
        {fields.map((field) => (
          <div className="field" key={field.key}>
            <div className="field-head">
              <span>{field.label}</span>
              <span className="spacer" />
              <button className="btn small ghost" onClick={() => copy(values[field.key])} disabled={!values[field.key]}>
                <Copy size={12} />
              </button>
            </div>
            <input
              className="input"
              style={{ height: 42, fontFamily: 'var(--mono)', fontSize: 13 }}
              value={values[field.key]}
              onChange={(event) => update(field.key, event.target.value)}
              placeholder={`输入${field.label.split(' ')[0]}…`}
              spellCheck={false}
            />
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
        <button
          className="btn small ghost"
          onClick={() => {
            setValues(EMPTY)
            setCustomInput('')
            setCustomOutput('')
            setError('')
          }}
        >
          <Eraser size={13} />
          清空全部
        </button>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <div className="section-title">
          自定义进制转换
          <span className="hint">支持 2 - 36 进制</span>
        </div>
        <div className="toolbar" style={{ marginTop: 0 }}>
          <span className="label-sm">源进制</span>
          <input
            className="input"
            type="number"
            min={2}
            max={36}
            value={fromBase}
            onChange={(event) => {
              const next = Math.max(2, Math.min(36, Number(event.target.value) || 2))
              setFromBase(next)
              if (customInput) convertCustom(customInput)
            }}
            style={{ width: 74 }}
          />
          <span className="label-sm">目标进制</span>
          <input
            className="input"
            type="number"
            min={2}
            max={36}
            value={toBaseValue}
            onChange={(event) => {
              const next = Math.max(2, Math.min(36, Number(event.target.value) || 2))
              setToBaseValue(next)
              if (customInput) {
                const parsed = parseBase(customInput, fromBase)
                setCustomOutput(parsed === null ? '输入不符合当前进制' : toBase(parsed, next).toUpperCase())
              }
            }}
            style={{ width: 74 }}
          />
          <input
            className="input wide"
            value={customInput}
            onChange={(event) => convertCustom(event.target.value)}
            placeholder="输入待转换数值…"
            spellCheck={false}
          />
          <button className="btn" onClick={() => copy(customOutput)} disabled={!customOutput || !!error}>
            <Copy size={14} />
            复制结果
          </button>
        </div>
        <div className={`path-box ${error ? 'error' : ''}`} style={{ marginTop: 12, minHeight: 40 }}>
          {error || customOutput || '输出结果将显示在这里'}
        </div>
      </div>
    </div>
  )
}
