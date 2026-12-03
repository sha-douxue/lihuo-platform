import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// 复用前端工程已有的 Vite 与 TypeScript，避免重复安装构建依赖
const here = dirname(fileURLToPath(import.meta.url))
const tools = resolve(here, '../frontend/node_modules')
const viteBin = resolve(tools, 'vite/bin/vite.js')
const tscBin = resolve(tools, 'typescript/bin/tsc')

/** 运行子进程并在失败时退出 */
function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: here, stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run(viteBin, ['build'])
run(tscBin, ['-p', 'tsconfig.build.json'])
console.log('武器库构建完成：dist/index.mjs, dist/index.cjs, dist/ctf-weaponry.umd.js, dist/types')
