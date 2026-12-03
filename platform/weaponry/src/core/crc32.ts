/** CRC32 校验算法实现 */

let table: Uint32Array | null = null

/** 初始化 CRC32 查找表 */
function buildTable(): Uint32Array {
  const data = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let value = i
    for (let j = 0; j < 8; j += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    data[i] = value >>> 0
  }
  return data
}

/** 计算字节数组的 CRC32 无符号整数 */
export function crc32Bytes(bytes: Uint8Array): number {
  if (!table) table = buildTable()
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

/** 计算 CRC32 并输出 8 位十六进制字符串 */
export function crc32Hex(bytes: Uint8Array): string {
  return crc32Bytes(bytes).toString(16).padStart(8, '0')
}
