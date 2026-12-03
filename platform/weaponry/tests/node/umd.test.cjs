const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const { runCoreTests } = require('./core-suite.cjs')

/** 在隔离上下文中按浏览器 script 方式加载 UMD 产物 */
function loadUmd() {
  const file = path.resolve(__dirname, '../../dist/ctf-weaponry.umd.js')
  const code = fs.readFileSync(file, 'utf8')
  const context = {
    TextEncoder,
    TextDecoder,
    crypto: globalThis.crypto,
    btoa,
    atob,
    console,
    setTimeout,
    clearTimeout,
    Uint8Array,
    Int8Array,
    Uint32Array,
    ArrayBuffer,
    DataView,
    BigInt,
    Math,
    Date,
    Promise,
  }
  context.globalThis = context
  vm.createContext(context)
  vm.runInContext(code, context, { filename: 'ctf-weaponry.umd.js' })
  return context.CTFWeaponry
}

test('UMD 产物可通过 script 标签全局变量使用', async () => {
  const api = loadUmd()
  assert.ok(api, '全局 CTFWeaponry 应存在')
  assert.equal(typeof api.createAgentClient, 'function')
  await runCoreTests(api, 'UMD')
})
