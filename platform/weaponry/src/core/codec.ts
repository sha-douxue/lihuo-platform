/** 内置编码/解码算法集合，全部在浏览器本地完成计算 */

export type CodecMode =
  | 'base64'
  | 'base32'
  | 'hex'
  | 'url'
  | 'unicode'
  | 'html'
  | 'binary'
  | 'js'
  | 'rot13'
  | 'caesar'
  | 'atbash'
  | 'morse'
  | 'bacon'
  | 'fence'
  | 'reverse'

export interface CodecOption {
  key: CodecMode
  label: string
  param?: 'shift' | 'rails'
  hint?: string
}

/** 可用的编码模式列表 */
export const CODEC_OPTIONS: CodecOption[] = [
  { key: 'base64', label: 'Base64' },
  { key: 'base32', label: 'Base32' },
  { key: 'hex', label: 'Hex 十六进制' },
  { key: 'url', label: 'URL 编码' },
  { key: 'unicode', label: 'Unicode 转义' },
  { key: 'html', label: 'HTML 实体' },
  { key: 'binary', label: '二进制' },
  { key: 'js', label: 'JS 转义' },
  { key: 'rot13', label: 'ROT13' },
  { key: 'caesar', label: '凯撒密码', param: 'shift', hint: '位移量 1-25' },
  { key: 'atbash', label: 'Atbash 反字母' },
  { key: 'morse', label: '摩尔斯电码' },
  { key: 'bacon', label: '培根密码' },
  { key: 'fence', label: '栅栏密码', param: 'rails', hint: '栏数 2-20' },
  { key: 'reverse', label: '文本反转' },
]

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

const MORSE_MAP: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
  I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
  Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--',
  '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...',
  ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-',
  '"': '.-..-.', '$': '...-..-', '@': '.--.-.',
}

const MORSE_REVERSE: Record<string, string> = Object.fromEntries(
  Object.entries(MORSE_MAP).map(([key, value]) => [value, key]),
)

const HTML_NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–',
}

/** 文本转 UTF-8 字节 */
function textToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

/** UTF-8 字节转文本 */
function bytesToText(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

/** 字节数组转十六进制 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 十六进制转字节数组 */
function hexToBytes(hex: string): Uint8Array {
  let clean = hex.replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '')
  if (clean.length % 2 !== 0) clean = '0' + clean
  const output = new Uint8Array(clean.length / 2)
  for (let i = 0; i < output.length; i += 1) {
    output[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  }
  return output
}

/** Base64 编码 */
function base64Encode(text: string): string {
  const bytes = textToBytes(text)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/** Base64 解码，兼容 URL 安全字符与缺失填充 */
function base64Decode(text: string): string {
  let clean = text.replace(/[\s\r\n]/g, '').replace(/-/g, '+').replace(/_/g, '/')
  const remainder = clean.length % 4
  if (remainder === 2) clean += '=='
  else if (remainder === 3) clean += '='
  else if (remainder === 1) throw new Error('Base64 长度不合法')
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytesToText(bytes)
}

/** Base32 编码 */
function base32Encode(text: string): string {
  const bytes = textToBytes(text)
  let value = 0
  let bits = 0
  let output = ''
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i]
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  while (output.length % 8 !== 0) output += '='
  return output
}

/** Base32 解码 */
function base32Decode(text: string): string {
  const clean = text.replace(/=+$/g, '').replace(/\s/g, '').toUpperCase()
  let value = 0
  let bits = 0
  const output: number[] = []
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char)
    if (index < 0) throw new Error(`Base32 含有非法字符：${char}`)
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return bytesToText(new Uint8Array(output))
}

/** 二进制字符串编码，每字节 8 位 */
function binaryEncode(text: string): string {
  return Array.from(textToBytes(text), (byte) => byte.toString(2).padStart(8, '0')).join(' ')
}

/** 二进制字符串解码，忽略非 0/1 字符 */
function binaryDecode(text: string): string {
  const clean = text.replace(/[^01]/g, '')
  if (clean.length % 8 !== 0) throw new Error('二进制长度不是 8 的倍数')
  const output = new Uint8Array(clean.length / 8)
  for (let i = 0; i < output.length; i += 1) {
    output[i] = parseInt(clean.slice(i * 8, i * 8 + 8), 2)
  }
  return bytesToText(output)
}

/** HTML 实体编码 */
function htmlEncode(text: string): string {
  return text.replace(/[\s\S]/g, (char) => {
    const code = char.codePointAt(0) ?? 0
    if (char === '&') return '&amp;'
    if (char === '<') return '&lt;'
    if (char === '>') return '&gt;'
    if (char === '"') return '&quot;'
    if (char === "'") return '&#39;'
    if (code > 126) return `&#x${code.toString(16)};`
    return char
  })
}

/** HTML 实体解码 */
function htmlDecode(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      return String.fromCodePoint(parseInt(entity.slice(2), 16))
    }
    if (entity.startsWith('#')) {
      return String.fromCodePoint(parseInt(entity.slice(1), 10))
    }
    return HTML_NAMED[entity.toLowerCase()] ?? match
  })
}

/** JS 转义编码 */
function jsEncode(text: string): string {
  let output = ''
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    const char = text[i]
    if (/[A-Za-z0-9]/.test(char)) {
      output += char
    } else if (code < 256) {
      output += '\\x' + code.toString(16).padStart(2, '0')
    } else {
      output += '\\u' + code.toString(16).padStart(4, '0')
    }
  }
  return output
}

/** JS 转义解码 */
function jsDecode(text: string): string {
  return text.replace(
    /\\x([0-9a-fA-F]{2})|\\u([0-9a-fA-F]{4})|\\([nrtbfv0'"\\])/g,
    (match, hex2: string, hex4: string, simple: string) => {
      if (hex2) return String.fromCharCode(parseInt(hex2, 16))
      if (hex4) return String.fromCharCode(parseInt(hex4, 16))
      const map: Record<string, string> = {
        n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0',
      }
      return map[simple] ?? simple ?? match
    },
  )
}

/** 凯撒密码加解密，保留大小写 */
function caesar(text: string, shift: number): string {
  const offset = ((shift % 26) + 26) % 26
  return text.replace(/[a-zA-Z]/g, (char) => {
    const base = char <= 'Z' ? 65 : 97
    return String.fromCharCode(((char.charCodeAt(0) - base + offset) % 26) + base)
  })
}

/** Atbash 反字母表 */
function atbash(text: string): string {
  return text.replace(/[a-zA-Z]/g, (char) => {
    const base = char <= 'Z' ? 65 : 97
    return String.fromCharCode(base + (25 - (char.charCodeAt(0) - base)))
  })
}

/** 摩尔斯编码，字母之间用空格、单词之间用 / */
function morseEncode(text: string): string {
  return text
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => Array.from(word).map((char) => MORSE_MAP[char] ?? char).join(' '))
    .join(' / ')
}

/** 摩尔斯解码 */
function morseDecode(text: string): string {
  return text
    .trim()
    .split(/\s*\/\s*|\s{3,}/)
    .filter(Boolean)
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .map((code) => MORSE_REVERSE[code] ?? code)
        .join(''),
    )
    .join(' ')
}

/** 培根密码编码（26 字母变体） */
function baconEncode(text: string): string {
  return Array.from(text.toUpperCase())
    .filter((char) => char >= 'A' && char <= 'Z')
    .map((char) => {
      const value = char.charCodeAt(0) - 65
      return value.toString(2).padStart(5, '0').replace(/0/g, 'A').replace(/1/g, 'B')
    })
    .join(' ')
}

/** 培根密码解码，兼容 A/B 与 0/1 两种载体 */
function baconDecode(text: string): string {
  const bits = text.toUpperCase().replace(/[^AB01]/g, '').replace(/0/g, 'A').replace(/1/g, 'B')
  if (bits.length % 5 !== 0) throw new Error('培根密码长度不是 5 的倍数')
  let output = ''
  for (let i = 0; i < bits.length; i += 5) {
    const value = parseInt(bits.slice(i, i + 5).replace(/A/g, '0').replace(/B/g, '1'), 2)
    output += value < 26 ? String.fromCharCode(65 + value) : '?'
  }
  return output
}

/** 栅栏密码加密 */
function fenceEncode(text: string, rails: number): string {
  const chars = Array.from(text)
  const count = Math.max(2, Math.min(20, Math.floor(rails) || 2))
  let output = ''
  for (let rail = 0; rail < count; rail += 1) {
    for (let i = rail; i < chars.length; i += count) output += chars[i]
  }
  return output
}

/** 栅栏密码解密 */
function fenceDecode(text: string, rails: number): string {
  const chars = Array.from(text)
  const count = Math.max(2, Math.min(20, Math.floor(rails) || 2))
  const output = new Array<string>(chars.length)
  let index = 0
  for (let rail = 0; rail < count; rail += 1) {
    for (let i = rail; i < chars.length; i += count) {
      output[i] = chars[index]
      index += 1
    }
  }
  return output.join('')
}

/** 统一转换入口：decode=false 编码，decode=true 解码 */
export function transform(mode: CodecMode, input: string, decode: boolean, param = 13): string {
  switch (mode) {
    case 'base64':
      return decode ? base64Decode(input) : base64Encode(input)
    case 'base32':
      return decode ? base32Decode(input) : base32Encode(input)
    case 'hex':
      return decode ? bytesToText(hexToBytes(input)) : bytesToHex(textToBytes(input))
    case 'url':
      return decode ? decodeURIComponent(input) : encodeURIComponent(input)
    case 'unicode':
      return decode
        ? input.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
        : Array.from(input)
            .map((char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'))
            .join('')
    case 'html':
      return decode ? htmlDecode(input) : htmlEncode(input)
    case 'binary':
      return decode ? binaryDecode(input) : binaryEncode(input)
    case 'js':
      return decode ? jsDecode(input) : jsEncode(input)
    case 'rot13':
      return caesar(input, decode ? -13 : 13)
    case 'caesar':
      return caesar(input, decode ? -param : param)
    case 'atbash':
      return atbash(input)
    case 'morse':
      return decode ? morseDecode(input) : morseEncode(input)
    case 'bacon':
      return decode ? baconDecode(input) : baconEncode(input)
    case 'fence':
      return decode ? fenceDecode(input, param) : fenceEncode(input, param)
    case 'reverse':
      return Array.from(input).reverse().join('')
    default:
      return input
  }
}
