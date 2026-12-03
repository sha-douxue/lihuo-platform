/** 全局消息提示 */
import { CheckCircle2, Info, XCircle } from 'lucide-react'

export interface ToastItem {
  id: number
  type: 'ok' | 'err' | 'info'
  text: string
}

interface ToastStackProps {
  items: ToastItem[]
  onDismiss: (id: number) => void
}

/** 消息提示堆栈组件 */
export function ToastStack({ items, onDismiss }: ToastStackProps) {
  return (
    <div className="toast-wrap">
      {items.map((item) => {
        const Icon = item.type === 'ok' ? CheckCircle2 : item.type === 'err' ? XCircle : Info
        return (
          <div
            key={item.id}
            className={`toast ${item.type}`}
            onClick={() => onDismiss(item.id)}
            role="status"
          >
            <Icon size={16} />
            <span>{item.text}</span>
          </div>
        )
      })}
    </div>
  )
}
