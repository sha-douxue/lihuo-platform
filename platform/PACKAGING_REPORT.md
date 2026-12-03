# 离火一键打包说明

本文档说明离火项目的打包方案、命令、产物结构与验证结果，供开发与维护人员参考。
最终用户请阅读发布包内的 `README.md`。

---

## 一、技术栈分析与方案选型

| 组成 | 技术 | 运行时要求 |
| --- | --- | --- |
| 后端 | Python 3.13 标准库 `http.server`（`platform/server.py`） | 仅需 Python，无 pip 第三方依赖 |
| 前端 | React 19 + TypeScript 5.8 + Vite 7 + Tailwind 4 | 仅构建期需要 Node.js |
| 静态资源 | `platform/web`（Vite 构建输出） | 随包内置 |
| 工具清单 | `platform/catalog/tools.json` | 随包内置 |
| AI 模块 | 标准库 `urllib` 实现（`platform/agent`） | 无额外 SDK |

**结论**：后端零第三方依赖，非常适合打成单文件可执行程序。

### 为什么选择 PyInstaller

- 成熟稳定，支持 Windows / macOS / Linux；
- 单文件模式内置 Python 解释器与标准库，终端用户无需安装任何环境；
- 项目后端只依赖标准库，打包体积小、兼容风险低；
- 不引入 Node/Java 之外的常驻依赖，构建机只需 Python + PyInstaller。

未选择的方案及原因：

- **Nuitka**：编译链路更重，构建时间长，对标准库动态导入兼容性调优成本更高；
- **Electron / Tauri 壳**：需要把 Python 后端再包一层，体积与复杂度显著增加；
- **便携 Python + 脚本**：仍需保留解释器目录，启动脚本易受路径与权限影响，不是真正的单文件；
- **Docker**：终端用户需要安装 Docker，违背“开箱即用”。

PyInstaller 不支持交叉编译，因此 **macOS / Linux 产物由 GitHub Actions 在对应原生系统上构建**（见 `.github/workflows/package.yml`），Windows 产物可本地一键构建。

---

## 二、打包相关文件

| 文件 | 作用 |
| --- | --- |
| `package.json`（项目根） | 定义统一命令 `npm run package` |
| `platform/packaging/build.py` | 一键构建入口：前端 → 清单 → PyInstaller → 组装 → 验证 |
| `platform/packaging/lihuo.spec` | PyInstaller 配置：单文件、资源清单、隐藏导入 |
| `platform/packaging/requirements-build.txt` | 锁定构建工具版本（PyInstaller 6.17.0） |
| `platform/packaging/launchers/` | Windows / Linux / macOS 启动脚本模板 |
| `platform/packaging/README_release.md` | 发布包内 README 模板（含版本、系统占位符） |
| `.github/workflows/package.yml` | 三系统原生构建与产物上传 |

---

## 三、一键打包命令

在项目根目录执行任意一条即可完成全量构建：

```bash
python platform/packaging/build.py
```

或使用 npm 脚本（需要构建机安装 Node.js）：

```bash
npm run package
```

常用参数：

| 参数 | 说明 |
| --- | --- |
| `--version 1.2.0` | 指定发布版本号（同时写入目录名与 README） |
| `--rebuild-frontend` | 强制重新构建前端（CI 使用） |
| `--skip-frontend` | 跳过前端构建，直接复用 `platform/web` |
| `--skip-verify` | 跳过打包后的冒烟验证 |

**脚本内部自动完成**：

1. 检测 Node.js：存在则执行 `npm run build`（缺少 `node_modules` 时自动 `npm ci`）；不存在则复用已有 `platform/web`；
2. 检查 `platform/catalog/tools.json`，缺失时调用 `build_catalog.py` 生成；
3. 检查 PyInstaller，缺失时按 `requirements-build.txt` 自动安装；
4. 调用 `lihuo.spec` 生成单文件 `Lihuo.exe` / `Lihuo`；
5. 组装发布目录、启动脚本、README 与 `tools/` 挂载点，并生成压缩包；
6. 以最小环境变量启动产物，验证核心接口与配置写入。

构建输出目录：

- `build/dist/Lihuo.exe`：PyInstaller 原始产物
- `build/pyinstaller/`：中间文件（可随时删除）
- `release/Lihuo-<版本>-<系统>-<架构>/`：发布目录
- `release/Lihuo-<版本>-<系统>-<架构>.zip`（Windows）或 `.tar.gz`（macOS / Linux）

---

## 四、产物结构

以 Windows 为例：

```text
Lihuo-1.2.0-windows-x64/
├── Lihuo.exe            # 单文件程序，内置 Python 运行时、前端与工具清单
├── 启动离火.bat          # 双击启动脚本
├── README.md            # 面向最终用户的使用说明
└── tools/
    └── README.txt       # 可选工具挂载点说明
```

- macOS 额外包含 `启动离火.command` 与 `start-lihuo.sh`；
- Linux 包含 `start-lihuo.sh`（已设置可执行权限）；
- 首次运行自动在程序同级创建 `lihuo-data/`（不可写时回退到用户数据目录），保存 AI 配置与目录缓存。

运行时路径规则（`server.py`）：

- 冻结模式：工具根目录 = 可执行程序所在目录；数据目录 = `lihuo-data/`；
- 支持环境变量 `LIHUO_ROOT`（工具根目录）、`LIHUO_DATA_DIR`（数据目录）、`LIHUO_CONFIG_PATH`（配置文件）；
- 源码模式行为保持不变，便于开发调试。

---

## 五、可用性验证

### 1. 构建期自动冒烟验证

每次打包后，脚本会在**最小环境变量**（仅保留系统 `System32`，清除 `PYTHONHOME` / `PYTHONPATH`，不包含 Node.js 与 Python 路径）下启动产物，并检查：

| 验证项 | 结果 |
| --- | --- |
| 服务启动与 `/api/health` | 通过 |
| 首页静态资源 `/` | 通过 |
| 工具目录 `/api/catalog` | 通过（168 项） |
| 环境检测 `/api/environment` | 通过 |
| AI 提供商 `/api/agent/providers` | 通过 |
| 平台自检 `/api/selftest` | 通过（10/10） |
| 配置写入数据目录 | 通过（`lihuo-data/agent-config.json`） |

验证通过后自动结束进程并清理临时目录；任一项失败则构建以非零状态退出。

### 2. 对接现有工具库验证

将产物从发布目录运行，并设置 `LIHUO_ROOT=E:\CTF工具包`：

```text
首页状态: 200
工具总数: 168　可启动: 163　分类: 14
自检: ok=True　passed=10/10
```

说明独立版可以直接复用现有工具包根目录，无需额外配置清单。

### 3. 回归测试

```bash
cd platform
python -m unittest discover -s tests
```

结果：**53 项测试全部通过**。

### 4. 干净系统验证说明

- 本机验证通过“最小环境变量 + 独立目录运行”模拟干净系统，确认不依赖本机 Node.js / Python；
- 具体做法：把 `release/Lihuo-1.2.0-windows-x64` 整体复制到 `%TEMP%\lihuo-cleanroom`，将 `PATH` 仅保留 `C:\Windows\System32`，清除 `PYTHONHOME` / `PYTHONPATH` 后运行。结果：
  - `health=healthy version=1.2.0`
  - `tools=168 available=0`（未挂载外部工具时的预期值）
  - `selftest=True 10/10`
- 在 GitHub Actions 的全新 `windows-latest`、`macos-latest`、`ubuntu-22.04` 运行器上，同一脚本会再次执行构建与冒烟验证；
- 产物仍依赖操作系统自身组件（图形界面、浏览器、系统 DLL / glibc），这是所有本地应用的正常前提。

### 5. 本次 Windows 产物实测数据

- `Lihuo.exe`：10,643,058 字节（约 10.2 MiB）
- 分发包：`release/Lihuo-1.2.0-windows-x64.zip`（约 10 MB）
- 首次完整构建约 58 秒；增量构建（前端缓存命中）约 26 秒
- 健康检查返回 `status=healthy, version=1.2.0`
- 挂载现有工具库后：工具总数 168、可启动 163、分类 14、自检 10/10

---

## 六、跨平台构建

### Windows

直接执行：

```bash
python platform/packaging/build.py
```

### macOS / Linux

在对应系统上执行同一命令：

```bash
python3 platform/packaging/build.py
```

或使用 GitHub Actions：

- 手动触发 `package` 工作流，或推送 `v*` 标签；
- 矩阵：`windows-latest`、`macos-latest`（Apple 芯片）、`ubuntu-22.04`（兼容 glibc 2.35+）；
- 每个系统都会执行构建与冒烟验证，并上传 `release/*.zip` / `release/*.tar.gz`。

> 说明：PyInstaller 只能生成当前系统的可执行文件，不能交叉编译。Intel 架构 Mac 如需原生包，可在 Intel Mac 上执行同一命令。

---

## 七、后续迭代维护注意事项

1. **版本号同步**：升级版本时修改 `build.py` 的 `DEFAULT_VERSION`、`package.json` 的 `version`，以及 `server.py` 中 `/api/health` 与启动横幅的版本号；发布目录名与 README 中的版本会自动替换。
2. **新增 Python 模块**：若在 `server.py` 内使用延迟导入，需同步加入 `lihuo.spec` 的 `hiddenimports`，否则冻结版会报 `ModuleNotFoundError`；建议新增模块后执行一次完整打包与冒烟验证。
3. **前端改动**：构建机需 Node.js；无 Node 环境时会复用旧的 `platform/web`，可能造成界面与源码不一致，正式发布请使用 `--rebuild-frontend`。
4. **工具清单**：新增或调整 `catalog/build_catalog.py` 后，执行 `python platform/catalog/build_catalog.py` 更新 `tools.json`，再打包。
5. **路径规范**：冻结模式下不要假设当前工作目录，统一使用 `ROOT_DIR` / `DATA_DIR` / `BUNDLE_DIR`；随包资源必须放在 `lihuo.spec` 的 `datas` 中。
6. **不要打包第三方工具与 JRE**：会显著增大体积且涉及授权；保持“程序与工具库分离”，通过 `LIHUO_ROOT` 或放到工具根目录复用。
7. **PyInstaller 版本**：`requirements-build.txt` 已锁定 6.17.0；升级前需在三套系统完整回归，关注 Python 小版本兼容性。
8. **安全与签名**：产物未做代码签名，Windows SmartScreen 与杀毒软件可能提示；正式对外分发建议购买证书签名，macOS 建议做公证（notarization）。
9. **密钥安全**：独立版配置写入可写数据目录，不会写入临时解压目录；请勿把包含密钥的 `agent-config.json` 打进发布包。
10. **清理构建缓存**：`build/` 可随时删除；重新打包会覆盖 `release/` 中同名目录与压缩包，历史版本请自行归档。

---

## 八、打包问题排查

| 现象 | 处理方式 |
| --- | --- |
| `未检测到 Node.js/npm` | 安装 Node.js 18+，或保留最新 `platform/web` 并使用 `--skip-frontend` |
| `PyInstaller 安装失败` | 检查网络/镜像源，手动执行 `python -m pip install -r platform/packaging/requirements-build.txt` |
| 冻结版提示模块不存在 | 将模块加入 `lihuo.spec` 的 `hiddenimports` 后重新打包 |
| 冒烟验证超时 | 首次单文件启动需解压，最长等待 120 秒；检查端口占用与杀毒软件拦截 |
| 首页 404 / 空白 | 确认 `platform/web/index.html` 存在，重新构建前端 |
| 配置未保存 | 确认数据目录可写（程序同级 `lihuo-data` 或用户数据目录） |
| Linux 无法运行 | 确认 64 位系统且 glibc ≥ 2.35；旧系统需在对应系统上自行构建 |
| macOS 提示无法验证开发者 | 右键“打开”，或在“隐私与安全性”中允许；正式分发建议签名与公证 |
