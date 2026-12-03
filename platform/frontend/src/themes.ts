/** 界面主题定义 */
export interface ThemeDef {
  id: string
  name: string
  colors: [string, string, string]
}

/** 可选主题列表，颜色用于切换菜单中的色块预览 */
export const THEMES: ThemeDef[] = [
  { id: 'dark', name: '深空蓝', colors: ['#070b14', '#22d3ee', '#a78bfa'] },
  { id: 'midnight', name: '暗夜紫', colors: ['#0a0716', '#c084fc', '#f472b6'] },
  { id: 'forest', name: '森林绿', colors: ['#04100c', '#34d399', '#22d3ee'] },
  { id: 'light', name: '明亮白', colors: ['#eef2f8', '#0891b2', '#7c3aed'] },
  { id: 'paper', name: '暖纸', colors: ['#f5efe2', '#b45309', '#0f766e'] },
  { id: 'sakura', name: '樱花粉', colors: ['#fdf2f7', '#db2777', '#7c3aed'] },
]

/** 默认主题 */
export const DEFAULT_THEME = 'dark'
