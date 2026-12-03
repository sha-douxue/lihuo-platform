/** 时间戳与日期时间转换 */

/** 时间戳解析结果 */
export interface ParsedTimestamp {
  /** 本地时间 YYYY-MM-DD HH:mm:ss */
  local: string
  /** UTC 时间字符串 */
  utc: string
  /** ISO 8601 字符串 */
  iso: string
  /** 秒级时间戳 */
  seconds: number
  /** 毫秒时间戳 */
  millis: number
}

/** 日期时间转时间戳结果 */
export interface TimestampInfo {
  seconds: number
  millis: number
  utc: string
}

/** 格式化为本地时间 YYYY-MM-DD HH:mm:ss */
export function formatLocal(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 格式化为 datetime-local 输入框使用的 YYYY-MM-DDTHH:mm:ss */
export function formatDateTimeInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 解析 10 位秒级或 13 位毫秒级时间戳，非法输入返回 null */
export function parseTimestamp(input: string | number): ParsedTimestamp | null {
  const raw = typeof input === 'number' ? String(input) : input.trim()
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) return null
  const millis = raw.length >= 13 ? value : value * 1000
  const date = new Date(millis)
  if (Number.isNaN(date.getTime())) return null
  return {
    local: formatLocal(date),
    utc: date.toUTCString(),
    iso: date.toISOString(),
    seconds: Math.floor(millis / 1000),
    millis,
  }
}

/** 把 Date 转换为秒级、毫秒级时间戳与 UTC 字符串，非法日期返回 null */
export function dateToTimestamps(date: Date): TimestampInfo | null {
  const millis = date.getTime()
  if (Number.isNaN(millis)) return null
  return {
    seconds: Math.floor(millis / 1000),
    millis,
    utc: date.toUTCString(),
  }
}

/** 解析 datetime-local 字符串（YYYY-MM-DDTHH:mm:ss），非法输入返回 null */
export function parseDateTimeInput(value: string): Date | null {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
