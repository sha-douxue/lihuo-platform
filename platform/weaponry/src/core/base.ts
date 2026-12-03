/** 进制转换：常用进制联动与 2 - 36 任意进制转换 */

/** 常用进制字段 */
export type CommonBaseField = 'bin' | 'oct' | 'dec' | 'hex'

/** 常用进制转换结果 */
export interface BaseValues {
  bin: string
  oct: string
  dec: string
  hex: string
}

/** 可用数字字符表，最大支持 36 进制 */
export const BASE_DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'

/** 校验进制范围，非法时抛出 RangeError */
function assertBase(base: number): void {
  if (!Number.isInteger(base) || base < 2 || base > 36) {
    throw new RangeError('进制必须是 2 到 36 之间的整数')
  }
}

/** 按任意进制解析字符串为 BigInt，包含非法字符时返回 null */
export function parseBase(input: string, base: number): bigint | null {
  assertBase(base)
  const clean = input.trim().toLowerCase()
  if (!clean) return null
  let value = 0n
  const radix = BigInt(base)
  for (const char of clean) {
    const digit = BASE_DIGITS.indexOf(char)
    if (digit < 0 || digit >= base) return null
    value = value * radix + BigInt(digit)
  }
  return value
}

/** 把 BigInt 转换为任意进制字符串，负数保留负号 */
export function toBase(value: bigint, base: number): string {
  assertBase(base)
  if (value === 0n) return '0'
  const negative = value < 0n
  let current = negative ? -value : value
  const radix = BigInt(base)
  let output = ''
  while (current > 0n) {
    output = BASE_DIGITS[Number(current % radix)] + output
    current /= radix
  }
  return negative ? `-${output}` : output
}

/**
 * 任意进制转换，输出大写。
 * 空输入返回空字符串；输入不合法时抛出 Error。
 */
export function convertBase(input: string, fromBase: number, toBaseValue: number): string {
  assertBase(fromBase)
  assertBase(toBaseValue)
  if (!input.trim()) return ''
  const parsed = parseBase(input, fromBase)
  if (parsed === null) throw new Error('输入包含非法字符或超出进制范围')
  return toBase(parsed, toBaseValue).toUpperCase()
}

/** 把某一常用进制的输入联动转换为二/八/十/十六进制，输入非法返回 null */
export function convertToCommonBases(input: string, field: CommonBaseField | number): BaseValues | null {
  const map: Record<CommonBaseField, number> = { bin: 2, oct: 8, dec: 10, hex: 16 }
  const base = typeof field === 'number' ? field : map[field]
  const parsed = parseBase(input, base)
  if (parsed === null) return null
  return {
    bin: toBase(parsed, 2),
    oct: toBase(parsed, 8),
    dec: toBase(parsed, 10),
    hex: toBase(parsed, 16),
  }
}
