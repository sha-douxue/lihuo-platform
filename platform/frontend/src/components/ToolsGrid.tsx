/** 工具卡片网格 */
import type { Category, Tool } from '../types'
import { ToolCard } from './ToolCard'

interface ToolsGridProps {
  tools: Tool[]
  categories: Category[]
  favorites: string[]
  launchingId: string | null
  onOpen: (tool: Tool) => void
  onLaunch: (tool: Tool) => void
  onReveal: (tool: Tool) => void
  onToggleFavorite: (id: string) => void
}

/** 工具网格组件 */
export function ToolsGrid({
  tools,
  categories,
  favorites,
  launchingId,
  onOpen,
  onLaunch,
  onReveal,
  onToggleFavorite,
}: ToolsGridProps) {
  const colorMap = new Map(categories.map((category) => [category.id, category]))

  return (
    <div className="tool-grid fade-in">
      {tools.map((tool, index) => (
        <ToolCard
          key={tool.id}
          tool={tool}
          index={index}
          category={colorMap.get(tool.category)}
          favorite={favorites.includes(tool.id)}
          launching={launchingId === tool.id}
          onOpen={onOpen}
          onLaunch={onLaunch}
          onReveal={onReveal}
          onToggleFavorite={onToggleFavorite}
        />
      ))}
    </div>
  )
}
