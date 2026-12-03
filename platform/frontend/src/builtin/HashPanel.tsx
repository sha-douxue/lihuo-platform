/** 哈希计算工作台：支持文本与文件，算法包含 MD5/SHA/CRC32 */
import { Copy, FileUp, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { md5Bytes } from '../lib/md5'
import { crc32Hex } from '../lib/crc32'
import { copyText, formatSize } from '../lib/format'

interface HashPanelProps {
  notify: (type: 'ok' | 'err' | 'info', text: string) => void
}

type DigestMap = Record<string, string>

const ALGORITHMS = [
  { key: 'md5', label: 'MD5' },
  { key: 'sha1', label: 'SHA-1' },
  { key: 'sha256', label: 'SHA-256' },
  { key: 'sha512', label: 'SHA-512' },
  { key: 'crc32', label: 'CRC32' },
]

/** 字节数组转十六进制字符串 */
function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 计算全部摘要 */
async function computeDigests(bytes: Uint8Array): Promise<DigestMap> {
  const result: DigestMap = {
    md5: md5Bytes(bytes),
    crc32: crc32Hex(bytes),
  }
  const source = bytes.slice()
  const [sha1, sha256, sha512] = await Promise.all([
    crypto.subtle.digest('SHA-1', source),
    crypto.subtle.digest('SHA-256', source),
    crypto.subtle.digest('SHA-512', source),
  ])
  result.sha1 = toHex(sha1)
  result.sha256 = toHex(sha256)
  result.sha512 = toHex(sha512)
  return result
}

/** 哈希计算面板 */
export function HashPanel({ notify }: HashPanelProps) {
  const [text, setText] = useState('flag{hash_me}')
  const [digests, setDigests] = useState<DigestMap>({})
  const [fileName, setFileName] = useState('')
  const [fileSize, setFileSize] = useState(0)
  const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  /** 重新计算当前输入的摘要 */
  const refresh = useCallback(async () => {
    setBusy(true)
    try {
      const bytes = fileBytes ?? new TextEncoder().encode(text)
      setDigests(await computeDigests(bytes))
    } catch {
      notify('err', '哈希计算失败，请检查输入')
    } finally {
      setBusy(false)
    }
  }, [fileBytes, text, notify])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh()
    }, 220)
    return () => window.clearTimeout(timer)
  }, [refresh])

  /** 读取用户选择的文件 */
  const readFile = async (file: File) => {
    if (file.size > 64 * 1024 * 1024) {
      notify('err', '文件超过 64 MB，建议使用桌面哈希工具')
      return
    }
    const buffer = await file.arrayBuffer()
    setFileBytes(new Uint8Array(buffer))
    setFileName(file.name)
    setFileSize(file.size)
    notify('info', `已载入文件：${file.name}`)
  }

  /** 复制单个摘要 */
  const copyDigest = async (value: string) => {
    const ok = await copyText(value)
    notify(ok ? 'ok' : 'err', ok ? '摘要已复制' : '复制失败')
  }

  return (
    <div>
      <div className="workbench" style={{ gridTemplateColumns: '1fr', marginTop: 0 }}>
        <div className="field">
          <div className="field-head">
            <span>{fileBytes ? `文件模式：${fileName}` : '文本模式'}</span>
            <span className="spacer" />
            {fileBytes && (
              <button
                className="btn small ghost"
                onClick={() => {
                  setFileBytes(null)
                  setFileName('')
                  setFileSize(0)
                  if (inputRef.current) inputRef.current.value = ''
                }}
              >
                切回文本
              </button>
            )}
            <button className="btn small ghost" onClick={() => void refresh()} disabled={busy}>
              <RefreshCw size={13} className={busy ? 'spin' : ''} />
              重新计算
            </button>
          </div>

          {fileBytes ? (
            <div
              className="panel"
              style={{ textAlign: 'center', padding: '34px 18px' }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                const file = event.dataTransfer.files?.[0]
                if (file) void readFile(file)
              }}
            >
              <FileUp size={28} style={{ color: 'var(--accent)' }} />
              <div style={{ marginTop: 10, fontWeight: 600 }}>{fileName}</div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>
                {formatSize(fileSize)} · 拖入其他文件可替换
              </div>
            </div>
          ) : (
            <textarea
              className="textarea"
              style={{ minHeight: 140 }}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="输入需要计算哈希的文本…"
              spellCheck={false}
            />
          )}
        </div>
      </div>

      <div className="toolbar">
        <button className="btn" onClick={() => inputRef.current?.click()}>
          <FileUp size={14} />
          选择文件计算
        </button>
        <input
          ref={inputRef}
          type="file"
          style={{ display: 'none' }}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void readFile(file)
          }}
        />
        <span className="label-sm">支持文本与文件，全部在浏览器本地计算，不会上传</span>
      </div>

      <div className="hash-grid" style={{ marginTop: 16 }}>
        {ALGORITHMS.map((algo) => (
          <div className="hash-item" key={algo.key}>
            <div className="algo">
              <span>{algo.label}</span>
              <span className="spacer" style={{ flex: 1 }} />
              <button
                className="btn small ghost"
                onClick={() => copyDigest(digests[algo.key] ?? '')}
                disabled={!digests[algo.key]}
                aria-label={`复制 ${algo.label}`}
              >
                <Copy size={12} />
              </button>
            </div>
            <div className={`value ${digests[algo.key] ? '' : 'empty'}`}>
              {digests[algo.key] ?? (busy ? '计算中…' : '—')}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
