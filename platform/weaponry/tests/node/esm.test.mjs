import assert from 'node:assert/strict'
import test from 'node:test'
import * as api from '../../dist/index.mjs'
import { runCoreTests } from './core-suite.cjs'

test('ESM 构建产物在 Node.js 中完整可用', async () => {
  assert.equal(typeof api.createAgentClient, 'function')
  await runCoreTests(api, 'ESM')
})
