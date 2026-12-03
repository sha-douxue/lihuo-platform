/** 格式化与通用辅助函数 */

/** 格式化文件大小 */
export function formatSize(bytes: number): string {
  if (!bytes) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${units[index]}`
}

/** 格式化运行时长 */
export function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  return `${hours} 小时 ${minutes % 60} 分钟`
}

/** 工具类型的中文名称 */
export function kindLabel(kind: string): string {
  const map: Record<string, string> = {
    exe: '可执行程序',
    jar: 'Java 应用',
    py: 'Python 脚本',
    bat: '批处理',
    url: '在线链接',
    lnk: '快捷方式',
    dir: '目录',
  }
  return map[kind] ?? kind
}

/** 复制文本到剪贴板，兼容不支持 Clipboard API 的环境；非浏览器环境返回 false */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || typeof document === 'undefined') return false
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

/** 合并 className，过滤空值 */
export function cx(...values: Array<string | null | undefined | false>): string {
  return values.filter(Boolean).join(' ')
}
