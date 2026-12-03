const assert = require('node:assert/strict')
const test = require('node:test')
const api = require('../../dist/index.cjs')
const { runCoreTests } = require('./core-suite.cjs')

test('CJS 构建产物可被 Node.js require 直接使用', async () => {
  assert.equal(typeof api.createAgentClient, 'function')
  await runCoreTests(api, 'CJS')
})
