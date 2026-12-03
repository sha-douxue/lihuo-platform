// 模拟普通 Vite 前端项目以 ESM 方式引入武器库
import { VERSION, md5Text, convertBase, transform, analyzeText } from '../../dist/index.mjs'

/** 断言辅助 */
function assertEqual(actual, expected) {
  if (actual !== expected) throw new Error(`期望 ${expected}，实际 ${actual}`)
}

const checks = [
  () => assertEqual(VERSION, '1.0.0'),
  () => assertEqual(md5Text('abc'), '900150983cd24fb0d6963f7d28e17f72'),
  () => assertEqual(convertBase('ff', 16, 2), '11111111'),
  () => assertEqual(transform('base64', 'abc', false), 'YWJj'),
  () => assertEqual(analyzeText('abc').chars, 3),
]

let passed = 0
for (const check of checks) {
  check()
  passed += 1
}

const ok = passed === checks.length
document.getElementById('app').textContent = `Weaponry consumer: ${passed}/${checks.length} ${ok ? 'PASS' : 'FAIL'}`
document.title = ok ? 'BUILD_PASS' : 'BUILD_FAIL'
