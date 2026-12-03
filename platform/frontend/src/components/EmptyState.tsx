/** 空状态占位组件 */
import type { ComponentType, ReactNode } from 'react'
import type { LucideProps } from 'lucide-react'

interface EmptyStateProps {
  icon: ComponentType<LucideProps>
  title: string
  desc?: string
  action?: ReactNode
}

/** 空状态组件 */
export function EmptyState({ icon: Icon, title, desc, action }: EmptyStateProps) {
  return (
    <div className="empty fade-in">
      <div className="icon-wrap">
        <Icon size={24} />
      </div>
      <h3>{title}</h3>
      {desc && <p>{desc}</p>}
      {action}
    </div>
  )
}
