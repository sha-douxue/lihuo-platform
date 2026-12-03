/** 文本分析：字符统计、香农熵、词频与十六进制预览 */

/** 文本分析结果 */
export interface TextStats {
  /** 字符数（按 Unicode 码点计） */
  chars: number
  /** UTF-8 字节数 */
  byteLength: number
  /** 行数 */
  lines: number
  /** 单词数（按空白分隔） */
  words: number
  /** 不同字符数 */
  unique: number
  /** 香农熵（按字符） */
  entropy: number
  /** 出现次数最多的字符及次数 */
  top: Array<[string, number]>
  /** 十六进制预览（字节之间空格分隔） */
  hex: string
  /** 是否因超出上限被截断 */
  truncated: boolean
}

/** 文本分析选项 */
export interface AnalyzeTextOptions {
  /** 词频返回数量，默认 12 */
  topLimit?: number
  /** 十六进制预览的最大字节数，默认 512 */
  hexLimit?: number
}

/** 文本快速操作 */
export type TextOperation = 'trim' | 'noBlank' | 'upper' | 'lower' | 'reverse'

/** 计算香农熵（按字符） */
export function shannonEntropy(text: string): number {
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

/** 分析文本统计信息 */
export function analyzeText(text: string, options: AnalyzeTextOptions = {}): TextStats {
  const topLimit = Math.max(1, Math.floor(options.topLimit ?? 12))
  const hexLimit = Math.max(1, Math.floor(options.hexLimit ?? 512))

  const chars = Array.from(text)
  const encoded = new TextEncoder().encode(text)
  const byteLength = encoded.length
  const lines = text ? text.split(/\r\n|\r|\n/).length : 0
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const unique = new Set(chars).size
  const entropy = shannonEntropy(text)

  const counts = new Map<string, number>()
  for (const char of chars) counts.set(char, (counts.get(char) ?? 0) + 1)
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, topLimit)

  const bytes = encoded.slice(0, hexLimit)
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ')

  return {
    chars: chars.length,
    byteLength,
    lines,
    words,
    unique,
    entropy,
    top,
    hex,
    truncated: byteLength > hexLimit,
  }
}

/** 应用文本快速操作 */
export function transformText(text: string, operation: TextOperation): string {
  switch (operation) {
    case 'trim':
      return text.trim()
    case 'noBlank':
      return text.split(/\r?\n/).filter((line) => line.trim()).join('\n')
    case 'upper':
      return text.toUpperCase()
    case 'lower':
      return text.toLowerCase()
    case 'reverse':
      return Array.from(text).reverse().join('')
    default:
      return text
  }
}
