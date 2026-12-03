/** 文本分析工作台：字符统计、熵值、词频与十六进制预览 */
import { Copy, Eraser, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { copyText } from '../lib/format'

interface TextPanelProps {
  notify: (type: 'ok' | 'err' | 'info', text: string) => void
}

/** 计算香农熵（按字符） */
function shannonEntropy(text: string): number {
  if (!text) return 0
  const counts = new Map<string, number>()
  for (const char of text) counts.set(char, (counts.get(char) ?? 0) + 1)
  const length = Array.from(text).length
  let entropy = 0
  counts.forEach((count) => {
    const probability = count / length
    entropy -= probability * Math.log2(probability)
  })
  return entropy
}

/** 文本分析面板 */
export function TextPanel({ notify }: TextPanelProps) {
  const [text, setText] = useState('flag{text_analysis_demo}\n第二行：Hello CTF 2026')

  const stats = useMemo(() => {
    const chars = Array.from(text)
    const byteLength = new TextEncoder().encode(text).length
    const lines = text ? text.split(/\r\n|\r|\n/).length : 0
    const words = text.trim() ? text.trim().split(/\s+/).length : 0
    const unique = new Set(chars).size
    const entropy = shannonEntropy(text)

    const counts = new Map<string, number>()
    for (const char of chars) counts.set(char, (counts.get(char) ?? 0) + 1)
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)

    const maxByte = 512
    const bytes = new TextEncoder().encode(text).slice(0, maxByte)
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ')
    return { chars: chars.length, byteLength, lines, words, unique, entropy, top, hex, truncated: byteLength > maxByte }
  }, [text])

  /** 应用快速文本操作 */
  const apply = (operation: 'trim' | 'noBlank' | 'upper' | 'lower' | 'reverse') => {
    if (operation === 'trim') setText(text.trim())
    if (operation === 'noBlank') setText(text.split(/\r?\n/).filter((line) => line.trim()).join('\n'))
    if (operation === 'upper') setText(text.toUpperCase())
    if (operation === 'lower') setText(text.toLowerCase())
    if (operation === 'reverse') setText(Array.from(text).reverse().join(''))
  }

  /** 复制十六进制预览 */
  const copyHex = async () => {
    const ok = await copyText(stats.hex)
    notify(ok ? 'ok' : 'err', ok ? '十六进制内容已复制' : '复制失败')
  }

  return (
    <div>
      <div className="field">
        <div className="field-head">
          <span>待分析文本</span>
          <span className="spacer" />
          <button className="btn small ghost" onClick={() => apply('noBlank')}>
            <Wand2 size={12} />
            删除空行
          </button>
          <button className="btn small ghost" onClick={() => apply('trim')}>
            去首尾空白
          </button>
          <button className="btn small ghost" onClick={() => setText('')}>
            <Eraser size={12} />
            清空
          </button>
        </div>
        <textarea
          className="textarea"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="粘贴需要分析的文本…"
          spellCheck={false}
          style={{ minHeight: 150 }}
        />
      </div>

      <div className="stat-grid" style={{ marginTop: 14 }}>
        <div className="mini-stat">
          <div className="num">{stats.chars}</div>
          <div className="lbl">字符数</div>
        </div>
        <div className="mini-stat">
          <div className="num">{stats.byteLength}</div>
          <div className="lbl">UTF-8 字节</div>
        </div>
        <div className="mini-stat">
          <div className="num">{stats.lines}</div>
          <div className="lbl">行数</div>
        </div>
        <div className="mini-stat">
          <div className="num">{stats.words}</div>
          <div className="lbl">单词数</div>
        </div>
        <div className="mini-stat">
          <div className="num">{stats.unique}</div>
          <div className="lbl">不同字符</div>
        </div>
        <div className="mini-stat">
          <div className="num">{stats.entropy.toFixed(2)}</div>
          <div className="lbl">香农熵</div>
        </div>
      </div>

      <div className="toolbar">
        <button className="btn small" onClick={() => apply('upper')}>转大写</button>
        <button className="btn small" onClick={() => apply('lower')}>转小写</button>
        <button className="btn small" onClick={() => apply('reverse')}>反转文本</button>
      </div>

      <div className="panel" style={{ marginTop: 18 }}>
        <div className="section-title">
          字符频率 Top 12
          <span className="hint">按出现次数排序</span>
        </div>
        {stats.top.length === 0 ? (
          <div className="label-sm">暂无数据</div>
        ) : (
          <div className="freq-list">
            {stats.top.map(([char, count]) => (
              <div className="freq-item" key={char}>
                <span className="freq-char">{char === ' ' ? '␠' : char === '\n' ? '↵' : char}</span>
                <div className="freq-bar">
                  <span style={{ width: `${(count / stats.top[0][1]) * 100}%` }} />
                </div>
                <span className="freq-count">{count}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="section-title">
          十六进制预览
          <span className="hint">{stats.truncated ? '仅显示前 512 字节' : '完整内容'}</span>
          <button className="btn small ghost" onClick={copyHex} disabled={!stats.hex}>
            <Copy size={12} />
            复制
          </button>
        </div>
        <div className="path-box" style={{ maxHeight: 140, overflow: 'auto' }}>
          {stats.hex || '暂无数据'}
        </div>
      </div>
    </div>
  )
}
