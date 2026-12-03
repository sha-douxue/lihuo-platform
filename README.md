# 离火（Lihuo）安全工具集成平台

离火是一个本地运行的 CTF / 安全工具集成平台：把散落在磁盘各处的可执行工具、脚本、在线工具链接
统一编排成可视化面板，并内置编码解码、哈希计算、文本处理等常用能力与 AI 助手。

后端仅依赖 Python 标准库，前端为 React + Vite，构建后由后端直接托管，开箱即可单进程运行。

## 功能概览

- **工具目录**：按分类列出本机工具，显示路径是否存在、文件大小、依赖（Java/Python）是否就绪
- **一键启动**：白名单方式启动 exe / jar / py / bat / url / 目录，避免任意命令执行
- **内置工具**：Base 家族编解码、Codec 编解码、MD5/CRC32 哈希、文本统计、时间戳转换
- **环境检测**：自动识别内置便携运行时、系统 Java、系统 Python
- **AI 助手**：支持 DeepSeek / OpenAI / Moonshot / 通义千问 / 智谱 / SiliconFlow / Ollama / Claude 等预设
- **武器库 SDK**：`platform/weaponry` 提供 ESM / CJS / UMD 三种格式与类型声明的独立算法包

## 目录结构

```
.
├── package.json                # 根级快捷命令（打包入口）
├── platform/
│   ├── server.py               # 后端服务（标准库实现，含静态资源托管与 API）
│   ├── catalog/tools.json      # 工具目录清单（分类与相对路径）
│   ├── agent/                  # AI 助手（提供商预设、客户端、配置脱敏）
│   ├── frontend/               # React + Vite 前端源码
│   ├── web/                    # 前端构建产物（由后端托管）
│   ├── weaponry/               # 可独立分发的算法 SDK（含多种模块格式）
│   ├── packaging/              # 一键打包脚本、PyInstaller spec 与启动器模板
│   └── tests/                  # 后端与 Agent 测试
└── README.md
```

## 快速开始（源码运行）

前置要求：Python 3.10 及以上（仅标准库，无需 pip 安装）。

```bash
# 在项目根目录执行
python platform/server.py
```

启动后默认监听 `http://127.0.0.1:8848` 并自动打开浏览器。常用参数：

```bash
python platform/server.py --port 9000      # 指定端口（被占用时自动顺延）
python platform/server.py --no-browser     # 不自动打开浏览器
python platform/server.py --host 0.0.0.0   # 允许局域网访问（注意安全风险）
```

如果只是想看前端界面而暂时没有工具库，平台仍可正常启动，工具列表会标记为「缺失」。

## 前端开发

```bash
cd platform/frontend
npm ci          # 或 npm install
npm run dev     # 本地开发服务器
npm run build   # 产物输出到 platform/web
```

后端会直接托管 `platform/web`，因此改完前端后重新 build 即可。

## 一键打包（生成免环境产物）

在项目根目录执行：

```bash
python platform/packaging/build.py
```

脚本会自动完成：前端构建（无 Node 时复用已有产物）→ 清单校验 → 安装 PyInstaller →
生成单文件可执行程序 → 组装发布目录与启动脚本 → 冒烟验证。产物位于 `release/`，
包含 Windows / macOS / Linux 对应的启动器与 README。可用参数：

```bash
python platform/packaging/build.py --rebuild-frontend   # 强制重建前端
python platform/packaging/build.py --skip-frontend      # 跳过前端构建
```

根目录 `package.json` 亦提供等价入口：`npm run package`。

## 接入自己的工具库

工具清单为 `platform/catalog/tools.json`，每项包含 `id`、`name`、`category`、`kind`
（exe/jar/py/bat/url/lnk/dir）与相对 `path`。把可执行程序放到清单描述的相对路径下，
平台即可识别。独立版程序会自动向上查找工具库根目录，也可通过环境变量 `LIHUO_ROOT`
显式指定；模型密钥是否随包发布与目录数据位置见 `platform/packaging/README_release.md`。

## 测试

```bash
python -m unittest discover -s platform/tests -v
cd platform/weaponry && npm test
```

## 安全说明

- `platform/agent/config.json` 保存本地 API 密钥，**不入库**，仓库只提供配置结构与脱敏逻辑
- 工具启动仅允许清单内的相对路径，不拼接任意用户命令
- 默认只监听 `127.0.0.1`；改为 `0.0.0.0` 前请确认所处网络环境可信

## 部署说明

本仓库为**源码仓库**，未启用 GitHub Pages：后端是本地 Python 服务，需在本机运行而非静态托管。
克隆后按「快速开始」或「一键打包」使用即可。第三方安全工具本体（IDA、Burp、WinHex 等）
与内置运行时（`platform/runtime`）因体积与授权原因不随仓库分发。
