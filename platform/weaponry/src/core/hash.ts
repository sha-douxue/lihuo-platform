/** 哈希计算：MD5、SHA-1、SHA-256、SHA-512、CRC32 */
import { md5Bytes } from './md5'
import { crc32Bytes, crc32Hex } from './crc32'

export { md5Bytes, md5Text } from './md5'
export { crc32Bytes, crc32Hex } from './crc32'

/** 支持的哈希算法 */
export type HashAlgorithm = 'md5' | 'sha1' | 'sha256' | 'sha512' | 'crc32'

/** 全部摘要结果 */
export interface DigestMap {
  md5: string
  sha1: string
  sha256: string
  sha512: string
  crc32: string
}

/** 哈希输入 */
export type HashInput = string | Uint8Array | ArrayBuffer

/** ArrayBuffer 转小写十六进制 */
export function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 统一转换为字节数组 */
function toBytes(input: HashInput): Uint8Array {
  if (typeof input === 'string') return new TextEncoder().encode(input)
  if (input instanceof Uint8Array) return input
  return new Uint8Array(input)
}

/** 计算单个算法摘要 */
export async function hashBytes(algorithm: HashAlgorithm, input: HashInput): Promise<string> {
  const bytes = toBytes(input)
  if (algorithm === 'md5') return md5Bytes(bytes)
  if (algorithm === 'crc32') return crc32Hex(bytes)

  const subtle = globalThis.crypto?.subtle
  if (!subtle) throw new Error('当前运行环境不支持 WebCrypto，无法计算 SHA 摘要')
  const name = algorithm === 'sha1' ? 'SHA-1' : algorithm === 'sha256' ? 'SHA-256' : 'SHA-512'
  const digest = await subtle.digest(name, bytes.slice())
  return toHex(digest)
}

/** 计算全部摘要，与内置哈希工作台行为一致 */
export async function computeDigests(input: HashInput): Promise<DigestMap> {
  const bytes = toBytes(input)
  const subtle = globalThis.crypto?.subtle
  if (!subtle) throw new Error('当前运行环境不支持 WebCrypto，无法计算 SHA 摘要')

  const [sha1, sha256, sha512] = await Promise.all([
    subtle.digest('SHA-1', bytes.slice()),
    subtle.digest('SHA-256', bytes.slice()),
    subtle.digest('SHA-512', bytes.slice()),
  ])

  return {
    md5: md5Bytes(bytes),
    crc32: crc32Hex(bytes),
    sha1: toHex(sha1),
    sha256: toHex(sha256),
    sha512: toHex(sha512),
  }
}
