/** 跨构建产物共用的核心能力断言集合 */
const assert = require('node:assert/strict')

/** 断言函数会抛出指定错误（兼容 vm 隔离上下文中的错误对象） */
function throwsMessage(fn, message) {
  assert.throws(fn, (error) => Boolean(error) && typeof error.message === 'string' && error.message.includes(message))
}

/** 运行全部核心能力测试 */
async function runCoreTests(api, label = 'bundle') {
  assert.equal(api.VERSION, '1.0.0', `${label}: 版本号`)
  assert.equal(typeof api.transform, 'function', `${label}: transform 导出`)

  // 编码解码
  assert.equal(api.transform('base64', 'flag{hello_ctf}', false), 'ZmxhZ3toZWxsb19jdGZ9')
  assert.equal(api.transform('base64', 'ZmxhZ3toZWxsb19jdGZ9', true), 'flag{hello_ctf}')
  assert.equal(api.transform('base64', '5Lit5paH', true), '中文')
  assert.equal(api.transform('base32', 'hello', false), 'NBSWY3DP')
  assert.equal(api.transform('base32', 'NBSWY3DP', true), 'hello')
  assert.equal(api.transform('hex', 'ABC', false), '414243')
  assert.equal(api.transform('hex', '414243', true), 'ABC')
  assert.equal(api.transform('url', 'a b&c', false), 'a%20b%26c')
  assert.equal(api.transform('url', 'a%20b%26c', true), 'a b&c')
  assert.equal(api.transform('unicode', 'A中', false), '\\u0041\\u4e2d')
  assert.equal(api.transform('unicode', '\\u0041\\u4e2d', true), 'A中')
  assert.equal(api.transform('html', '&<>', false), '&amp;&lt;&gt;')
  assert.equal(api.transform('html', '&amp;&lt;&gt;', true), '&<>')
  assert.equal(api.transform('binary', 'A', false), '01000001')
  assert.equal(api.transform('binary', '01000001', true), 'A')
  assert.equal(api.transform('js', 'A\n', false), 'A\\x0a')
  assert.equal(api.transform('js', 'A\\x0a', true), 'A\n')
  assert.equal(api.transform('rot13', 'Hello', false), 'Uryyb')
  assert.equal(api.transform('caesar', 'abc', false, 3), 'def')
  assert.equal(api.transform('caesar', 'def', true, 3), 'abc')
  assert.equal(api.transform('atbash', 'abc', false), 'zyx')
  assert.equal(api.transform('morse', 'SOS', false), '... --- ...')
  assert.equal(api.transform('morse', '... --- ...', true), 'SOS')
  assert.equal(api.transform('bacon', 'AB', false), 'AAAAA AAAAB')
  assert.equal(api.transform('bacon', 'AAAAA AAAAB', true), 'AB')
  assert.equal(api.transform('fence', 'abcdef', false, 2), 'acebdf')
  assert.equal(api.transform('fence', 'acebdf', true, 2), 'abcdef')
  assert.equal(api.transform('reverse', '你好abc', false), 'cba好你')
  assert.equal(api.CODEC_OPTIONS.length, 15, `${label}: 编码模式数量`)

  throwsMessage(() => api.transform('base64', 'a', true), 'Base64 长度不合法')
  throwsMessage(() => api.transform('base32', '1', true), '非法字符')
  throwsMessage(() => api.transform('binary', '0101', true), '8 的倍数')
  throwsMessage(() => api.transform('bacon', 'AAA', true), '5 的倍数')

  // 进制转换
  assert.equal(api.parseBase('ff', 16), 255n)
  assert.equal(api.parseBase('2', 2), null)
  assert.equal(api.toBase(255n, 16), 'ff')
  assert.equal(api.toBase(-10n, 2), '-1010')
  assert.equal(api.convertBase('255', 10, 16), 'FF')
  assert.equal(api.convertBase('ff', 16, 2), '11111111')
  assert.equal(api.convertBase('zz', 36, 10), '1295')
  assert.equal(api.convertBase('', 10, 16), '')
  const common = api.convertToCommonBases('ff', 'hex')
  assert.equal(common.bin, '11111111')
  assert.equal(common.oct, '377')
  assert.equal(common.dec, '255')
  assert.equal(common.hex, 'ff')
  assert.equal(api.parseBase('12345678901234567890', 10), 12345678901234567890n)
  assert.throws(() => api.parseBase('1', 1), (error) => Boolean(error) && error.name === 'RangeError')
  throwsMessage(() => api.convertBase('2', 2, 10), '非法字符')

  // 文本分析
  assert.equal(api.shannonEntropy('aaaa'), 0)
  assert.equal(api.shannonEntropy('ab'), 1)
  const stats = api.analyzeText('ab\ncd')
  assert.equal(stats.chars, 5)
  assert.equal(stats.byteLength, 5)
  assert.equal(stats.lines, 2)
  assert.equal(stats.words, 2)
  assert.equal(stats.unique, 5)
  assert.ok(Math.abs(stats.entropy - Math.log2(5)) < 1e-12)
  assert.equal(stats.top.length, 5)
  assert.equal(stats.truncated, false)
  assert.equal(api.analyzeText('').lines, 0)
  const longStats = api.analyzeText('A'.repeat(600), { hexLimit: 512 })
  assert.equal(longStats.truncated, true)
  assert.equal(longStats.hex.split(' ').length, 512)
  assert.equal(api.analyzeText('a b', { topLimit: 1 }).top.length, 1)
  assert.equal(api.transformText(' a \n\n b ', 'trim'), 'a \n\n b')
  assert.equal(api.transformText(' a \n\n b ', 'noBlank'), ' a \n b ')
  assert.equal(api.transformText('Ab', 'lower'), 'ab')
  assert.equal(api.transformText('ab', 'reverse'), 'ba')

  // 时间戳
  assert.equal(api.parseTimestamp('0'), null)
  assert.equal(api.parseTimestamp('abc'), null)
  const parsed = api.parseTimestamp('1700000000')
  assert.equal(parsed.seconds, 1700000000)
  assert.equal(parsed.millis, 1700000000000)
  assert.equal(parsed.iso, '2023-11-14T22:13:20.000Z')
  assert.equal(api.parseTimestamp(1700000000000).iso, parsed.iso)
  assert.equal(api.dateToTimestamps(new Date(1700000000000)).seconds, 1700000000)
  assert.equal(api.dateToTimestamps(new Date('invalid')), null)
  assert.match(api.formatDateTimeInput(new Date(1700000000000)), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
  assert.equal(api.parseDateTimeInput('invalid'), null)

  // 哈希
  assert.equal(api.md5Text(''), 'd41d8cd98f00b204e9800998ecf8427e')
  assert.equal(api.md5Text('abc'), '900150983cd24fb0d6963f7d28e17f72')
  assert.equal(api.crc32Hex(new TextEncoder().encode('123456789')), 'cbf43926')

  const digests = await api.computeDigests('abc')
  assert.equal(digests.md5, '900150983cd24fb0d6963f7d28e17f72')
  assert.equal(digests.sha1, 'a9993e364706816aba3e25717850c26c9cd0d89d')
  assert.equal(digests.sha256, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.equal(
    digests.sha512,
    'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
  )
  assert.equal(digests.crc32, '352441c2')
  assert.equal(await api.hashBytes('sha256', new Uint8Array([97, 98, 99])), digests.sha256)
  assert.equal(await api.hashBytes('md5', new TextEncoder().encode('abc').buffer), digests.md5)

  // 格式化
  assert.equal(api.formatSize(0), '—')
  assert.equal(api.formatSize(100), '100 B')
  assert.equal(api.formatSize(1024), '1.0 KB')
  assert.equal(api.formatSize(1536), '1.5 KB')
  assert.equal(api.formatUptime(30), '30 秒')
  assert.equal(api.formatUptime(90), '1 分钟')
  assert.equal(api.formatUptime(3700), '1 小时 1 分钟')
  assert.equal(api.kindLabel('exe'), '可执行程序')
  assert.equal(api.kindLabel('unknown'), 'unknown')
  assert.equal(await api.copyText('x'), false)
  assert.equal(api.cx('a', null, 'b', false), 'a b')
}

module.exports = { runCoreTests }
