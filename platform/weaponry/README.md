# CTF 工具箱通用武器库（@ctf-toolbox/weaponry）

将工具箱中可移植的能力抽取为独立、零运行时依赖的 JavaScript 库，可在浏览器、Node.js 和任意前端框架中直接使用。

当前版本：**1.0.0**

## 1. 构建产物与入口声明

| 使用场景 | 产物文件 | package.json 字段 |
| --- | --- | --- |
| ESM / Vite / Webpack / Rollup | `dist/index.mjs` | `module`、`exports.import` |
| Node.js `require` | `dist/index.cjs` | `main`、`exports.require` |
| 浏览器 `<script>` 全局变量 | `dist/ctf-weaponry.umd.js` | `unpkg`、`jsdelivr` |
| TypeScript 类型声明 | `dist/types/index.d.ts` | `types`、`exports.types` |
| 版本声明 | `package.json` + `VERSION` 常量 | `version` |

UMD 全局变量名：`CTFWeaponry`。

## 2. 引入方式

### 2.1 ESM（推荐）

```js
import { transform, md5Text, convertBase, analyzeText, parseTimestamp } from '@ctf-toolbox/weaponry'

transform('base64', 'flag{hello}', false) // 'ZmxhZ3toZWxsb30='
md5Text('abc')                            // '900150983cd24fb0d6963f7d28e17f72'
convertBase('ff', 16, 2)                  // '11111111'
```

未发布到 npm 时，可在业务项目中通过本地路径引用：

```json
{
  "dependencies": {
    "@ctf-toolbox/weaponry": "file:../platform/weaponry"
  }
}
```

或直接引用构建产物 `dist/index.mjs`。

### 2.2 CommonJS

```js
const { md5Text, transform } = require('@ctf-toolbox/weaponry')
```

### 2.3 浏览器 script 标签

```html
<script src="./dist/ctf-weaponry.umd.js"></script>
<script>
  console.log(CTFWeaponry.transform('base64', 'abc', false)) // 'YWJj'
</script>
```

### 2.4 前端框架

库本身不依赖 React/Vue，直接在组件或工具模块中按 ESM 引入即可。Vite、Webpack、Rollup、esbuild 均可正常打包。

## 3. 功能与 API

所有函数沿用工具箱内置工具的原有算法、参数顺序与输出格式，未做行为变更。

### 3.1 编码解码（codec）

| API | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `CODEC_OPTIONS` | — | `CodecOption[]` | 15 种编码模式及参数提示 |
| `transform(mode, input, decode, param?)` | `mode` 见下表；`decode=true` 解码；`param` 默认 13 | `string` | 统一编码/解码入口 |

支持模式：`base64`、`base32`、`hex`、`url`、`unicode`、`html`、`binary`、`js`、`rot13`、`caesar`（`param` 位移 1-25）、`atbash`、`morse`、`bacon`、`fence`（`param` 栏数 2-20）、`reverse`。

输入非法时抛出 `Error`，例如 `Base64 长度不合法`、`Base32 含有非法字符`。

### 3.2 进制转换（base）

| API | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `parseBase(input, base)` | `base` 2-36 | `bigint \| null` | 非法字符返回 `null`，非法进制抛 `RangeError` |
| `toBase(value, base)` | `value: bigint` | `string` | 负数保留负号 |
| `convertBase(input, fromBase, toBase)` | 2-36 | `string` | 输出大写；空输入返回空串；非法输入抛 `Error` |
| `convertToCommonBases(input, field)` | `field` 为 `bin/oct/dec/hex` 或进制数 | `BaseValues \| null` | 联动二/八/十/十六进制 |
| `BASE_DIGITS` | — | `string` | 0-9a-z 字符表 |

### 3.3 文本分析（text）

| API | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `shannonEntropy(text)` | `string` | `number` | 按字符计算香农熵 |
| `analyzeText(text, options?)` | `topLimit` 默认 12；`hexLimit` 默认 512 | `TextStats` | 字符数、UTF-8 字节、行数、单词数、不同字符、熵、Top 字符、十六进制预览 |
| `transformText(text, operation)` | `trim/noBlank/upper/lower/reverse` | `string` | 文本快速处理 |

### 3.4 时间戳（time）

| API | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `parseTimestamp(input)` | 10 位秒级 / 13 位毫秒级，字符串或数字 | `ParsedTimestamp \| null` | 含本地时间、UTC、ISO、秒、毫秒 |
| `dateToTimestamps(date)` | `Date` | `TimestampInfo \| null` | 非法日期返回 `null` |
| `formatLocal(date)` | `Date` | `string` | `YYYY-MM-DD HH:mm:ss` |
| `formatDateTimeInput(date)` | `Date` | `string` | `YYYY-MM-DDTHH:mm:ss` |
| `parseDateTimeInput(value)` | `string` | `Date \| null` | 解析 datetime-local 字符串 |

### 3.5 哈希（hash）

| API | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `md5Text(text)` | `string` | `string` | MD5 十六进制 |
| `md5Bytes(bytes)` | `Uint8Array` | `string` | MD5 十六进制 |
| `crc32Bytes(bytes)` | `Uint8Array` | `number` | 无符号整数 |
| `crc32Hex(bytes)` | `Uint8Array` | `string` | 8 位十六进制 |
| `toHex(buffer)` | `ArrayBuffer` | `string` | 小写十六进制 |
| `hashBytes(algorithm, input)` | `md5/sha1/sha256/sha512/crc32`；输入 `string \| Uint8Array \| ArrayBuffer` | `Promise<string>` | 单算法摘要 |
| `computeDigests(input)` | 同上 | `Promise<DigestMap>` | 一次计算全部 5 种摘要 |

SHA 系列依赖运行环境的 WebCrypto（`globalThis.crypto.subtle`）。不支持的旧环境会抛出明确错误。

### 3.6 格式化（format）

`formatSize(bytes)`、`formatUptime(seconds)`、`kindLabel(kind)`、`copyText(text)`、`cx(...values)`。

`copyText` 在非浏览器环境直接返回 `false`，不会抛异常。

### 3.7 Agent 客户端（agent）

用于调用工具箱平台的统一大模型接口，浏览器与 Node.js 18+ 均可使用（Node 需全局 `fetch`）。

```js
import { createAgentClient } from '@ctf-toolbox/weaponry'

const agent = createAgentClient({ baseUrl: 'http://127.0.0.1:8848', timeoutMs: 60000 })
const providers = await agent.getProviders()
const config = await agent.getConfig()
await agent.updateConfig({ provider: 'deepseek', model: 'deepseek-chat', api_key: 'sk-...' })
const reply = await agent.chat({
  messages: [{ role: 'user', content: '你好' }],
  temperature: 0.7,
  max_tokens: 1024,
})
```

| 方法 | 请求 | 返回 |
| --- | --- | --- |
| `getProviders()` | `GET /api/agent/providers` | `AgentProvider[]` |
| `getConfig()` | `GET /api/agent/config` | `AgentConfig`（密钥脱敏） |
| `updateConfig(changes)` | `POST /api/agent/config` | `AgentConfig` |
| `chat(options)` | `POST /api/agent/chat` | `AgentReply` |

失败统一抛出 `AgentApiError`，包含 `code` 与 `status`：

| code | 含义 |
| --- | --- |
| `AGENT_REQUEST_FAILED` | 服务端业务失败 |
| `AGENT_TIMEOUT` | 客户端请求超时 |
| `AGENT_NETWORK_ERROR` | 网络不可达或 fetch 失败 |
| `AGENT_UNSUPPORTED` | 环境缺少 fetch |

可直接使用服务端返回的错误码，如 `AGENT_AUTH_FAILED`、`AGENT_RATE_LIMITED`。

## 4. 兼容性

| 环境 | 验证方式 | 结果 |
| --- | --- | --- |
| Node.js ESM | 导入 `dist/index.mjs`，执行全部核心断言 | 通过 |
| Node.js CJS | `require('dist/index.cjs')`，执行全部核心断言 | 通过 |
| 浏览器 script | UMD 全局 `CTFWeaponry`，18 项断言 | 18/18 通过 |
| Vite 前端工程 | 独立 consumer 工程打包并在浏览器运行 | 5/5 通过 |
| TypeScript（无 DOM 类型库） | 仅 `lib: ES2020` 下编译类型声明 | 通过 |
| Agent 客户端 | 本地 Mock 服务：配置读取/更新、对话、401、超时、网络错误 | 通过 |
| 原有前端工程 | `platform/frontend` 构建与启动方式保持不变 | 通过 |

运行要求：

- 浏览器：支持 ES2020、BigInt、TextEncoder、WebCrypto 的现代浏览器
- Node.js：`>= 18`（SHA 摘要需要全局 WebCrypto，`fetch` 需要 Node 18+）
- 无任何运行时第三方依赖

## 5. 本地开发与构建隔离

- 前端工程仍使用原有 `platform/frontend` 目录与 `npm run dev` 启动方式，未改动任何调用逻辑
- 武器库位于独立目录 `platform/weaponry`，构建产物输出到自身 `dist`
- 构建脚本复用前端工程已安装的 Vite 与 TypeScript，不新增依赖

```bash
cd platform/weaponry
npm run build          # 生成 ESM/CJS/UMD 与类型声明
npm test               # Node ESM/CJS/UMD + Agent 兼容性测试
npm run test:types     # 校验类型声明不依赖 DOM 类型库
npm run test:consumer  # 验证 Vite 工程可直接打包引入
npm run test:browser   # 启动浏览器测试页 http://127.0.0.1:8899/tests/browser/index.html
npm run test:all       # 依次执行 Node、类型与打包器测试
```

## 6. 扩展新工具

1. 在 `src/core/` 新增纯函数模块，避免依赖 DOM 或 Node 专有 API。
2. 在 `src/index.ts` 增加 `export * from './core/xxx'`。
3. 在 `tests/node/core-suite.cjs` 增加标准向量或往返断言，保证三种产物同步验证。
4. 执行 `npm run build && npm test`。

需要环境能力的函数（如文件系统、进程启动）不应放入本库，应继续由平台后端提供。
