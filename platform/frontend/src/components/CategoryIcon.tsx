/** 图标映射：把后端返回的分类图标名映射为 lucide 图标 */
import {
  AppWindow,
  Coffee,
  Cpu,
  FileCode2,
  Folder,
  Globe,
  Image,
  Key,
  Link,
  Music,
  Package,
  Radar,
  Search,
  Server,
  Terminal,
  Trophy,
  Unlock,
  Wifi,
} from 'lucide-react'
import type { ComponentType } from 'react'
import type { LucideProps } from 'lucide-react'

const CATEGORY_ICONS: Record<string, ComponentType<LucideProps>> = {
  radar: Radar,
  globe: Globe,
  key: Key,
  image: Image,
  search: Search,
  cpu: Cpu,
  unlock: Unlock,
  folder: Folder,
  trophy: Trophy,
  server: Server,
  wifi: Wifi,
  link: Link,
  music: Music,
  package: Package,
}

const KIND_ICONS: Record<string, ComponentType<LucideProps>> = {
  exe: AppWindow,
  jar: Coffee,
  py: FileCode2,
  bat: Terminal,
  url: Globe,
  lnk: Link,
  dir: Folder,
}

/** 渲染分类图标 */
export function CategoryIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = CATEGORY_ICONS[name] ?? Package
  return <Icon {...props} />
}

/** 渲染工具类型图标 */
export function KindIcon({ kind, ...props }: { kind: string } & LucideProps) {
  const Icon = KIND_ICONS[kind] ?? Package
  return <Icon {...props} />
}
