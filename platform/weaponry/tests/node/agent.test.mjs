import assert from 'node:assert/strict'
import http from 'node:http'
import test from 'node:test'
import { AgentApiError, createAgentClient } from '../../dist/index.mjs'

/** 启动本地 Mock Agent 服务 */
function startServer() {
  let lastBody = null
  const server = http.createServer((request, response) => {
    let raw = ''
    request.on('data', (chunk) => {
      raw += chunk
    })
    request.on('end', () => {
      /** 返回 JSON 响应 */
      const send = (status, body) => {
        response.writeHead(status, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify(body))
      }

      if (request.url === '/api/agent/providers') {
        return send(200, {
          ok: true,
          data: [{
            id: 'ollama',
            name: 'Ollama 本地模型',
            protocol: 'openai',
            base_url: 'http://127.0.0.1:11434/v1',
            default_model: 'qwen2',
            requires_key: false,
            env_key: '',
            description: '本地模型',
          }],
        })
      }

      if (request.url === '/api/agent/config' && request.method === 'GET') {
        return send(200, {
          ok: true,
          data: {
            provider: 'ollama',
            provider_name: 'Ollama 本地模型',
            protocol: 'openai',
            base_url: 'http://127.0.0.1:11434/v1',
            model: 'qwen2',
            timeout: 120,
            max_retries: 0,
            requires_key: false,
            has_api_key: false,
            api_key_masked: '',
            api_key_source: 'none',
            config_path: 'agent/config.json',
          },
        })
      }

      if (request.url === '/api/agent/config' && request.method === 'POST') {
        lastBody = JSON.parse(raw || '{}')
        return send(200, {
          ok: true,
          data: {
            provider: lastBody.provider ?? 'ollama',
            provider_name: 'DeepSeek',
            protocol: 'openai',
            base_url: 'https://api.deepseek.com/v1',
            model: lastBody.model ?? 'deepseek-chat',
            timeout: lastBody.timeout ?? 60,
            max_retries: lastBody.max_retries ?? 2,
            requires_key: true,
            has_api_key: Boolean(lastBody.api_key),
            api_key_masked: lastBody.api_key ? 'sk-1****abcd' : '',
            api_key_source: lastBody.api_key ? 'file' : 'none',
            config_path: 'agent/config.json',
          },
        })
      }

      if (request.url === '/api/agent/chat' && request.method === 'POST') {
        lastBody = JSON.parse(raw || '{}')
        if (lastBody.model === 'fail') {
          return send(401, { ok: false, code: 'AGENT_AUTH_FAILED', message: '密钥无效' })
        }
        if (lastBody.model === 'slow') {
          setTimeout(() => send(200, { ok: true, data: {} }), 300)
          return
        }
        if (lastBody.model === 'bad-json') {
          response.writeHead(200, { 'Content-Type': 'text/plain' })
          response.end('oops')
          return
        }
        return send(200, {
          ok: true,
          data: {
            id: 'reply-1',
            provider: 'ollama',
            model: lastBody.model ?? 'qwen2',
            role: 'assistant',
            content: `收到：${lastBody.messages.at(-1).content}`,
            finish_reason: 'stop',
            usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 },
            latency_ms: 12,
          },
        })
      }

      send(404, { ok: false, code: 'NOT_FOUND', message: '接口不存在' })
    })
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({ server, port })
    })
  })
}

test('Agent 客户端在 Node.js 中完成配置读取、更新与对话', async (t) => {
  const { server, port } = await startServer()
  t.after(() => server.close())
  const client = createAgentClient({ baseUrl: `http://127.0.0.1:${port}`, timeoutMs: 2000 })

  const providers = await client.getProviders()
  assert.equal(providers.length, 1)
  assert.equal(providers[0].id, 'ollama')

  const config = await client.getConfig()
  assert.equal(config.provider, 'ollama')
  assert.equal(config.has_api_key, false)

  const updated = await client.updateConfig({ provider: 'deepseek', model: 'deepseek-chat', api_key: 'sk-test' })
  assert.equal(updated.provider, 'deepseek')
  assert.equal(updated.has_api_key, true)
  assert.equal(updated.api_key_masked, 'sk-1****abcd')

  const reply = await client.chat({
    messages: [{ role: 'user', content: '你好' }],
    temperature: 0.3,
    max_tokens: 64,
  })
  assert.equal(reply.content, '收到：你好')
  assert.equal(reply.usage.total_tokens, 7)

  await assert.rejects(
    () => client.chat({ messages: [{ role: 'user', content: 'hi' }], model: 'fail' }),
    (error) => error instanceof AgentApiError && error.code === 'AGENT_AUTH_FAILED' && error.status === 401,
  )

  await assert.rejects(
    () => client.chat({ messages: [{ role: 'user', content: 'hi' }], model: 'bad-json' }),
    (error) => error instanceof AgentApiError && error.code === 'AGENT_REQUEST_FAILED',
  )

  const fastClient = createAgentClient({ baseUrl: `http://127.0.0.1:${port}`, timeoutMs: 50 })
  await assert.rejects(
    () => fastClient.chat({ messages: [{ role: 'user', content: 'slow' }], model: 'slow' }),
    (error) => error instanceof AgentApiError && error.code === 'AGENT_TIMEOUT',
  )
})

test('Agent 客户端在网络不可用时返回统一错误码', async () => {
  const client = createAgentClient({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 500 })
  await assert.rejects(
    () => client.getProviders(),
    (error) => error instanceof AgentApiError && error.code === 'AGENT_NETWORK_ERROR',
  )
})
