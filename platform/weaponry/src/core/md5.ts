/** MD5 摘要算法（RFC 1321）实现，用于浏览器端离线哈希计算 */

const SHIFT = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
]

const K = new Uint32Array(64)
for (let i = 0; i < 64; i += 1) {
  K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
}

/** 32 位循环左移 */
function rotl(value: number, count: number): number {
  return ((value << count) | (value >>> (32 - count))) >>> 0
}

/** 按 MD5 规则补位：0x80 + 0 填充 + 64 位小端长度 */
function pad(bytes: Uint8Array): Uint8Array {
  const length = bytes.length
  const bitLength = length * 8
  const withOne = length + 1
  const zeroCount = ((56 - (withOne % 64)) + 64) % 64
  const total = withOne + zeroCount + 8
  const output = new Uint8Array(total)
  output.set(bytes)
  output[length] = 0x80
  const view = new DataView(output.buffer)
  view.setUint32(total - 8, bitLength >>> 0, true)
  view.setUint32(total - 4, Math.floor(bitLength / 0x100000000), true)
  return output
}

/** 把 32 位字转换为小端十六进制字符串 */
function wordToHex(word: number): string {
  let text = ''
  for (let i = 0; i < 4; i += 1) {
    text += ((word >>> (i * 8)) & 0xff).toString(16).padStart(2, '0')
  }
  return text
}

/** 计算字节数组的 MD5 十六进制摘要 */
export function md5Bytes(bytes: Uint8Array): string {
  const message = pad(bytes)
  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476

  for (let offset = 0; offset < message.length; offset += 64) {
    const block = new Uint32Array(16)
    for (let i = 0; i < 16; i += 1) {
      const p = offset + i * 4
      block[i] = message[p] | (message[p + 1] << 8) | (message[p + 2] << 16) | (message[p + 3] << 24)
    }

    let a = a0
    let b = b0
    let c = c0
    let d = d0

    for (let i = 0; i < 64; i += 1) {
      let f = 0
      let g = 0
      if (i < 16) {
        f = (b & c) | (~b & d)
        g = i
      } else if (i < 32) {
        f = (d & b) | (~d & c)
        g = (5 * i + 1) & 15
      } else if (i < 48) {
        f = b ^ c ^ d
        g = (3 * i + 5) & 15
      } else {
        f = c ^ (b | ~d)
        g = (7 * i) & 15
      }
      const sum = (a + f + K[i] + block[g]) >>> 0
      const nextB = (b + rotl(sum, SHIFT[i])) >>> 0
      a = d
      d = c
      c = b
      b = nextB
    }

    a0 = (a0 + a) >>> 0
    b0 = (b0 + b) >>> 0
    c0 = (c0 + c) >>> 0
    d0 = (d0 + d) >>> 0
  }

  return wordToHex(a0) + wordToHex(b0) + wordToHex(c0) + wordToHex(d0)
}

/** 计算字符串的 MD5 十六进制摘要 */
export function md5Text(text: string): string {
  return md5Bytes(new TextEncoder().encode(text))
}
