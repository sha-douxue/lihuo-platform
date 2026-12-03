// 仅用于校验类型声明不依赖 DOM 类型库
import type { AgentConfig, TextStats } from '@ctf-toolbox/weaponry'
import {
  analyzeText,
  computeDigests,
  convertBase,
  createAgentClient,
  md5Text,
  transform,
} from '@ctf-toolbox/weaponry'

const stats: TextStats = analyzeText('abc')
const client = createAgentClient({ baseUrl: 'http://127.0.0.1:8848', timeoutMs: 5000 })

/** 组合调用，确保导出类型与函数签名可用 */
export async function run(): Promise<AgentConfig> {
  const digest = await computeDigests('abc')
  const encoded = transform('base64', 'abc', false)
  const config = await client.getConfig()
  return { ...config, model: `${md5Text(encoded)}-${convertBase('ff', 16, 10)}-${digest.md5}-${stats.chars}` }
}
