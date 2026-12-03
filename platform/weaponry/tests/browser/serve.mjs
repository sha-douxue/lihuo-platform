import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// 本地静态服务器，用于在真实浏览器中验证 UMD 产物
const root = fileURLToPath(new URL('../..', import.meta.url))
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}

const server = createServer(async (request, response) => {
  const pathname = decodeURIComponent((request.url ?? '/').split('?')[0])
  const relative = pathname === '/'
    ? 'tests/browser/index.html'
    : pathname.startsWith('/consumer/')
      ? `.tmp/consumer/${pathname.slice('/consumer/'.length)}`
      : pathname
  const withIndex = relative.endsWith('/') ? `${relative}index.html` : relative
  const target = normalize(join(root, withIndex))
  if (!target.startsWith(root.endsWith(sep) ? root : root + sep)) {
    response.writeHead(403)
    response.end('forbidden')
    return
  }
  try {
    const data = await readFile(target)
    response.writeHead(200, { 'Content-Type': contentTypes[extname(target)] ?? 'application/octet-stream' })
    response.end(data)
  } catch {
    response.writeHead(404)
    response.end('not found')
  }
})

server.listen(8899, '127.0.0.1', () => {
  console.log('浏览器兼容性测试页：http://127.0.0.1:8899/tests/browser/index.html')
})
