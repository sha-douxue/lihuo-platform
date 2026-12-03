# -*- coding: utf-8 -*-
"""离火平台后端。

仅使用 Python 标准库，无需 pip 安装任何依赖：
- 提供前端静态资源与 SPA 回退
- 提供工具目录、环境检测、启动、定位、自检等 JSON API
- 通过白名单方式启动本地工具，避免任意命令执行
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# 目录常量：兼容源码运行与 PyInstaller 冻结运行
FROZEN = bool(getattr(sys, "frozen", False))
PLATFORM_DIR = Path(__file__).resolve().parent
# 打包后静态资源位于 PyInstaller 解压目录（_MEIPASS）
BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", str(PLATFORM_DIR)))
SOURCE_ROOT = PLATFORM_DIR.parent


def _default_data_dir() -> Path:
    """返回可写的数据目录：源码模式用平台目录，独立版优先使用程序同级目录。"""
    if not FROZEN:
        return PLATFORM_DIR
    primary = Path(sys.executable).resolve().parent / "lihuo-data"
    try:
        primary.mkdir(parents=True, exist_ok=True)
        probe = primary / ".write-test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
        return primary
    except OSError:
        fallback_root = os.environ.get("LOCALAPPDATA") or str(Path.home() / ".local" / "share")
        fallback = Path(fallback_root) / "Lihuo"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


def _detect_tool_root(start: Path, max_levels: int = 3) -> Path | None:
    """从起始目录向上查找已存在的工具库根目录。

    识别标志为 platform/catalog/tools.json，用于独立版放在源码树内时
    自动复用现有工具库，避免把程序所在目录误判为工具根目录。
    """
    current = start
    for _ in range(max_levels + 1):
        try:
            if (current / "platform" / "catalog" / "tools.json").is_file():
                return current
        except OSError:
            pass
        parent = current.parent
        if parent == current:
            break
        current = parent
    return None


def _default_root_dir() -> Path:
    """返回冻结模式下的默认工具根目录，优先自动发现现有工具库。"""
    exe_dir = Path(sys.executable).resolve().parent
    return _detect_tool_root(exe_dir) or exe_dir


ROOT_DIR = (
    Path(os.environ["LIHUO_ROOT"]).expanduser().resolve()
    if os.environ.get("LIHUO_ROOT")
    else (_default_root_dir() if FROZEN else SOURCE_ROOT)
)
DATA_DIR = (
    Path(os.environ["LIHUO_DATA_DIR"]).expanduser().resolve()
    if os.environ.get("LIHUO_DATA_DIR")
    else _default_data_dir()
)
WEB_DIR = BUNDLE_DIR / "web"
CATALOG_DIR = DATA_DIR / "catalog"
RUNTIME_DIR = (ROOT_DIR / "platform" / "runtime") if FROZEN else PLATFORM_DIR / "runtime"
CATALOG_FILE = CATALOG_DIR / "tools.json"
BUNDLED_CATALOG_FILE = BUNDLE_DIR / "catalog" / "tools.json"

# 独立版的模型密钥与目录数据保存在可写数据目录，避免写入临时解压目录
if FROZEN:
    os.environ.setdefault("LIHUO_CONFIG_PATH", str(DATA_DIR / "agent-config.json"))

# 便携版 Python 的 ._pth 会限制搜索路径，这里显式把平台目录加入 sys.path
if str(PLATFORM_DIR) not in sys.path:
    sys.path.insert(0, str(PLATFORM_DIR))

START_TIME = time.time()
SERVER_PORT = 8848
CATALOG_LOCK = threading.Lock()
CATALOG_CACHE: dict | None = None

# 便携版 Python 的 ._pth 会禁用脚本目录自动加入 sys.path，
# 通过包装器显式补充脚本所在目录，保证 sqlmap 等依赖同级模块的脚本可启动。
PY_RUN_WRAPPER = (
    "import os,runpy,sys;"
    "p=sys.argv[1];"
    "sys.path.insert(0,os.path.dirname(p));"
    "sys.argv=sys.argv[1:];"
    "runpy.run_path(p,run_name='__main__')"
)

# Windows 新控制台标志
CREATE_NEW_CONSOLE = 0x00000010 if os.name == "nt" else 0

# 允许托管的静态文件后缀
STATIC_MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".map": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
}


# ---------------------------------------------------------------------------
# 通用工具函数
# ---------------------------------------------------------------------------

def _is_subpath(path: Path, parent: Path) -> bool:
    """判断 path 是否位于 parent 目录之内（兼容不同 Python 版本）。"""
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def find_executable(name: str, extra_dirs: list[Path] | None = None) -> str | None:
    """在附加目录与 PATH 中查找可执行文件，返回绝对路径。"""
    exe = name + (".exe" if os.name == "nt" and not name.endswith(".exe") else "")
    for folder in extra_dirs or []:
        candidate = folder / exe
        if candidate.is_file():
            return str(candidate)
    found = shutil.which(name)
    return found


def run_version(command: list[str], timeout: float = 4.0) -> str:
    """执行版本命令并返回首行输出，失败时返回空字符串。"""
    try:
        proc = subprocess.run(
            command,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=timeout,
            encoding="utf-8",
            errors="ignore",
        )
        text = (proc.stdout or "").strip()
        return text.splitlines()[0].strip() if text else ""
    except Exception:
        return ""


def python_executable() -> str:
    """优先返回内置便携 Python；独立版不回退到打包器自身解释器。"""
    candidates = [
        RUNTIME_DIR / "python" / "python.exe",
        ROOT_DIR / "platform" / "runtime" / "python" / "python.exe",
    ]
    for bundled in candidates:
        if bundled.is_file():
            return str(bundled)
    if FROZEN:
        return ""
    return sys.executable


def java_executable() -> str | None:
    """优先返回内置 JRE，其次 JAVA_HOME，最后 PATH 中的 java。"""
    bundled = RUNTIME_DIR / "jre" / "bin" / "java.exe"
    if bundled.is_file():
        return str(bundled)
    java_home = os.environ.get("JAVA_HOME")
    if java_home:
        candidate = Path(java_home) / "bin" / "java.exe"
        if candidate.is_file():
            return str(candidate)
    return find_executable("java")


# ---------------------------------------------------------------------------
# 目录加载与增强
# ---------------------------------------------------------------------------

def _read_json(path: Path) -> dict | None:
    """安全读取 JSON 文件，失败时返回 None。"""
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _dependency_status(tool: dict) -> list[str]:
    """返回工具缺失的运行时依赖列表。"""
    missing = []
    if "java" in tool.get("needs", []) and not java_executable():
        missing.append("java")
    if "python" in tool.get("needs", []) and not python_executable():
        missing.append("python")
    return missing


def tool_path(tool: dict) -> Path:
    """把目录中的相对路径转换为当前系统的绝对路径。"""
    return ROOT_DIR / str(tool.get("path", "")).replace("\\", "/")


def enrich_tool(tool: dict) -> dict:
    """为工具补充存在性、文件大小、依赖缺失等运行时信息。"""
    item = dict(tool)
    target = tool_path(tool)
    exists = target.exists()
    item["exists"] = exists
    item["size"] = target.stat().st_size if exists and target.is_file() else 0
    item["missingDeps"] = _dependency_status(tool)
    item["launchable"] = exists and not item["missingDeps"]
    item["absPath"] = str(target)
    return item


def load_catalog(force: bool = False) -> dict:
    """加载工具目录（tools.json + discovered.json），并增强运行时信息。"""
    global CATALOG_CACHE
    with CATALOG_LOCK:
        if CATALOG_CACHE is not None and not force:
            return CATALOG_CACHE

        base = _read_json(CATALOG_FILE)
        if base is None and BUNDLED_CATALOG_FILE != CATALOG_FILE:
            # 独立版首次运行时使用随包目录
            base = _read_json(BUNDLED_CATALOG_FILE)
        base = base or {
            "version": 1, "categories": [], "tools": [], "root": str(ROOT_DIR)
        }
        tools = [dict(t) for t in base.get("tools", [])]

        categories = base.get("categories", [])
        counts = {}
        for tool in tools:
            counts[tool.get("category")] = counts.get(tool.get("category"), 0) + 1
        for cat in categories:
            cat["count"] = counts.get(cat["id"], 0)

        enriched = [enrich_tool(t) for t in tools]
        available = sum(1 for t in enriched if t["exists"])
        CATALOG_CACHE = {
            "version": base.get("version", 1),
            "generatedAt": base.get("generatedAt", ""),
            "root": str(ROOT_DIR),
            "categories": categories,
            "tools": enriched,
            "stats": {
                "total": len(enriched),
                "available": available,
                "missing": len(enriched) - available,
                "categories": len(categories),
            },
        }
        return CATALOG_CACHE


def find_tool(tool_id: str) -> dict | None:
    """按 ID 查找工具，返回增强后的工具信息。"""
    for tool in load_catalog()["tools"]:
        if tool["id"] == tool_id:
            return tool
    return None


# ---------------------------------------------------------------------------
# 启动与定位
# ---------------------------------------------------------------------------

def build_command(tool: dict) -> tuple[list[str] | None, str | None]:
    """构建启动命令。

    返回 (命令行参数列表, 错误信息)。对于 url/lnk 等由系统关联程序打开的
    类型，命令行列表为 None。
    """
    target = tool_path(tool)
    if not target.exists():
        return None, "工具文件不存在：%s" % tool["path"]

    kind = tool["kind"]
    args = [str(a) for a in tool.get("args", [])]

    if kind in ("url", "lnk", "dir"):
        return None, None
    if kind == "exe":
        return [str(target)] + args, None
    if kind == "jar":
        java = java_executable()
        if not java:
            return None, "未检测到 Java 运行环境，无法启动该 Jar 工具"
        return [java, "-jar", str(target)] + args, None
    if kind == "py":
        python = python_executable()
        if not python:
            return None, "未检测到 Python 运行环境"
        return [python, "-c", PY_RUN_WRAPPER, str(target)] + args, None
    if kind == "bat":
        comspec = os.environ.get("COMSPEC", "cmd.exe")
        return [comspec, "/c", str(target)] + args, None
    return None, "不支持的工具类型：%s" % kind


def _powershell_quote(value: str) -> str:
    """把参数转换为 PowerShell 单引号字面量。"""
    return "'" + value.replace("'", "''") + "'"


def launch_tool(tool: dict, dry_run: bool = False) -> dict:
    """启动指定工具，返回执行结果；dry_run 仅预览命令不执行。"""
    cmd, error = build_command(tool)
    if error:
        return {"ok": False, "message": error, "command": ""}

    target = tool_path(tool)
    kind = tool["kind"]

    if cmd is None:
        # 系统关联方式打开 URL 快捷方式、快捷方式文件或目录
        if dry_run:
            return {"ok": True, "message": "将使用系统默认程序打开", "command": str(target)}
        try:
            os.startfile(str(target))  # type: ignore[attr-defined]
            return {"ok": True, "pid": None, "message": "已调用系统默认程序打开", "command": str(target)}
        except Exception as exc:
            return {"ok": False, "message": "打开失败：%s" % exc, "command": str(target)}

    preview = subprocess.list2cmdline(cmd)
    if dry_run:
        return {"ok": True, "message": "命令预览", "command": preview}

    cwd = str(target.parent)
    try:
        if tool.get("terminal") and os.name == "nt":
            # 使用 PowerShell 在独立终端中保持窗口，便于查看输出
            inner = "& " + " ".join(_powershell_quote(part) for part in cmd)
            proc = subprocess.Popen(
                ["powershell.exe", "-NoLogo", "-NoExit", "-Command", inner],
                cwd=cwd,
                creationflags=CREATE_NEW_CONSOLE,
            )
        else:
            proc = subprocess.Popen(cmd, cwd=cwd)
        return {
            "ok": True,
            "pid": proc.pid,
            "message": "已启动：%s" % tool["name"],
            "command": preview,
        }
    except Exception as exc:
        return {"ok": False, "message": "启动失败：%s" % exc, "command": preview}


def reveal_tool(tool: dict) -> dict:
    """在资源管理器中定位工具文件。"""
    target = tool_path(tool)
    if not target.exists():
        return {"ok": False, "message": "文件不存在：%s" % tool["path"]}
    try:
        if target.is_dir():
            os.startfile(str(target))  # type: ignore[attr-defined]
        else:
            subprocess.Popen(["explorer.exe", "/select,%s" % target])
        return {"ok": True, "message": "已打开所在目录"}
    except Exception as exc:
        return {"ok": False, "message": "打开目录失败：%s" % exc}


# ---------------------------------------------------------------------------
# 环境检测与自检
# ---------------------------------------------------------------------------

def detect_environment() -> dict:
    """检测平台运行环境与关键运行时。"""
    catalog = load_catalog()
    java = java_executable()
    python = python_executable()
    node = find_executable("node")
    git = find_executable("git")
    runtimes = [
        {
            "key": "python",
            "name": "Python",
            "found": bool(python),
            "path": python,
            "version": sys.version.split()[0] if python == sys.executable else run_version([python, "--version"]),
            "bundled": python.startswith(str(RUNTIME_DIR)),
            "optional": FROZEN,
            "desc": "竞赛脚本与 SQLMap 等 Python 工具的运行基础",
        },
        {
            "key": "java",
            "name": "Java (JRE)",
            "found": bool(java),
            "path": java or "",
            "version": run_version([java, "-version"]) if java else "",
            "bundled": bool(java and java.startswith(str(RUNTIME_DIR))),
            "optional": FROZEN,
            "desc": "Burp、StegSolve、JEB 等 Jar 工具的运行基础",
        },
        {
            "key": "node",
            "name": "Node.js",
            "found": bool(node),
            "path": node or "",
            "version": run_version([node, "--version"]) if node else "",
            "bundled": False,
            "desc": "前端开发与部分 Node 脚本使用",
        },
        {
            "key": "git",
            "name": "Git",
            "found": bool(git),
            "path": git or "",
            "version": run_version([git, "--version"]) if git else "",
            "bundled": False,
            "desc": "源码泄露利用与版本管理",
        },
        {
            "key": "powershell",
            "name": "PowerShell",
            "found": bool(find_executable("powershell")),
            "path": find_executable("powershell") or "",
            "version": "Windows 内置终端",
            "bundled": False,
            "desc": "命令行工具的独立终端宿主",
        },
    ]
    return {
        "os": {
            "platform": sys.platform,
            "name": "Windows" if os.name == "nt" else sys.platform,
            "python": sys.version.split()[0],
            "arch": "64 位" if sys.maxsize > 2 ** 32 else "32 位",
            "root": str(ROOT_DIR),
        },
        "runtimes": runtimes,
        "tools": catalog["stats"],
        "server": {
            "uptime": int(time.time() - START_TIME),
            "pid": os.getpid(),
            "port": SERVER_PORT,
        },
    }


def run_selftest() -> dict:
    """执行平台级自检，覆盖目录、静态资源、启动命令与环境。"""
    checks = []

    def add(name: str, ok: bool, detail: str = ""):
        """追加一条自检结果。"""
        checks.append({"name": name, "ok": bool(ok), "detail": detail})

    # 1. 目录加载
    try:
        catalog = load_catalog(force=True)
        add("工具目录加载", len(catalog["tools"]) > 0,
            "共 %d 个工具" % len(catalog["tools"]))
    except Exception as exc:
        add("工具目录加载", False, str(exc))
        catalog = {"tools": [], "categories": [], "stats": {}}

    # 2. 分类有效性
    cat_ids = {c["id"] for c in catalog["categories"]}
    bad = [t["id"] for t in catalog["tools"] if t["category"] not in cat_ids]
    add("分类引用有效", not bad, "异常条目：%d" % len(bad))

    # 3. ID 唯一性
    ids = [t["id"] for t in catalog["tools"]]
    add("工具 ID 唯一", len(ids) == len(set(ids)), "重复：%d" % (len(ids) - len(set(ids))))

    # 4. 前端构建产物
    index = WEB_DIR / "index.html"
    add("前端构建产物", index.is_file(), str(index))

    # 5. 可启动工具统计
    available = [t for t in catalog["tools"] if t["exists"]]
    add("工具文件可访问", len(available) > 0 or FROZEN,
        "可访问 %d / %d" % (len(available), len(catalog["tools"])) +
        ("（独立版可放入工具目录）" if FROZEN and not available else ""))

    # 6. 启动命令生成（每种类型抽样）
    kinds = {}
    for tool in catalog["tools"]:
        kinds.setdefault(tool["kind"], tool)
    command_errors = []
    checked = 0
    for kind, tool in kinds.items():
        if kind in ("url", "lnk", "dir"):
            continue
        # 独立版未随包附带第三方工具时，跳过对应类型的命令生成检查
        if FROZEN and not tool_path(tool).exists():
            continue
        checked += 1
        cmd, error = build_command(tool)
        if error:
            command_errors.append("%s: %s" % (kind, error))
        elif not cmd:
            command_errors.append("%s: 空命令" % kind)
    if checked == 0 and FROZEN:
        add("启动命令生成", not command_errors, "未放入外部工具，跳过命令生成检查")
    else:
        add("启动命令生成", not command_errors,
            "；".join(command_errors) if command_errors else "覆盖 %d 种类型" % checked)

    # 7. 运行时环境
    java = java_executable()
    if FROZEN:
        add("Java 运行时", True, java or "未检测到 Java（可选，仅 Jar 类工具需要）")
        add("Python 运行时", True, "平台运行时已内置；脚本类工具需系统 Python")
    else:
        add("Java 运行时", bool(java), java or "未检测到 Java，Jar 类工具不可用")
        add("Python 运行时", bool(python_executable()), python_executable())

    # 8. 根目录权限
    add("工具根目录可读", ROOT_DIR.is_dir(), str(ROOT_DIR))

    # 9. 主工具清单
    try:
        from catalog.build_catalog import parse_curated
        curated = parse_curated()
        add("主工具清单", len(curated) > 0, "人工维护主工具 %d 项" % len(curated))
    except Exception as exc:
        add("主工具清单", False, str(exc))

    passed = sum(1 for c in checks if c["ok"])
    return {
        "passed": passed,
        "total": len(checks),
        "ok": passed == len(checks),
        "checks": checks,
        "time": time.strftime("%Y-%m-%d %H:%M:%S"),
    }


def rescan_tools() -> dict:
    """重建主工具清单。

    仅依据人工维护的主工具清单重新生成 tools.json，不再扫描工具子目录，
    避免把主工具内部的子程序混入目录。
    """
    global CATALOG_CACHE
    try:
        from catalog.build_catalog import build
        CATALOG_DIR.mkdir(parents=True, exist_ok=True)
        build(root=ROOT_DIR, output=CATALOG_FILE)
    except Exception as exc:
        return {"ok": False, "message": "清单重建失败：%s" % exc}

    # 清理历史自动发现缓存，确保只保留主工具
    legacy = CATALOG_DIR / "discovered.json"
    if legacy.is_file():
        try:
            legacy.unlink()
        except OSError:
            pass

    with CATALOG_LOCK:
        CATALOG_CACHE = None
    catalog = load_catalog(force=True)
    return {
        "ok": True,
        "added": 0,
        "total": catalog["stats"]["total"],
        "message": "已重建主工具清单，共 %d 项（不收录工具子目录内容）" % catalog["stats"]["total"],
    }


# ---------------------------------------------------------------------------
# HTTP 服务
# ---------------------------------------------------------------------------

class ToolboxHandler(BaseHTTPRequestHandler):
    """处理静态资源与 JSON API 请求。"""

    server_version = "CTFToolbox/1.0"

    def log_message(self, fmt, *args):
        """精简日志输出，避免刷屏。"""
        sys.stdout.write("[%s] %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    # -- 响应辅助 ---------------------------------------------------------
    def send_json(self, payload: dict, status: int = 200):
        """发送 JSON 响应。"""
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, message: str, status: int = 400):
        """发送错误 JSON。"""
        self.send_json({"ok": False, "message": message}, status)

    def send_file(self, path: Path, cache: bool = False):
        """发送静态文件。"""
        try:
            data = path.read_bytes()
        except Exception as exc:
            self.send_error_json("读取文件失败：%s" % exc, 500)
            return
        mime = STATIC_MIME.get(path.suffix.lower())
        if not mime:
            mime = mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        if cache:
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def read_body(self) -> dict:
        """读取并解析请求体 JSON。"""
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > 2 * 1024 * 1024:
                return {}
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    def send_agent_exception(self, exc: Exception):
        """把 Agent 模块异常转换为统一错误响应。"""
        from agent.errors import AgentError
        if isinstance(exc, AgentError):
            self.send_json(exc.to_dict(), exc.http_status)
        else:
            self.send_json(
                {"ok": False, "code": "INTERNAL_ERROR", "message": "Agent 服务内部错误：%s" % exc},
                500,
            )

    # -- 路由 -------------------------------------------------------------
    def do_GET(self):
        """处理 GET 请求。"""
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)
        query = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            self.send_json({
                "ok": True,
                "status": "healthy",
                "uptime": int(time.time() - START_TIME),
                "time": time.strftime("%Y-%m-%d %H:%M:%S"),
                "version": "1.2.0",
            })
            return
        if path == "/api/catalog":
            self.send_json(load_catalog())
            return
        if path == "/api/environment":
            self.send_json(detect_environment())
            return
        if path == "/api/selftest":
            self.send_json(run_selftest())
            return
        if path == "/api/tool":
            tool = find_tool(query.get("id", [""])[0])
            if not tool:
                self.send_error_json("未找到工具", 404)
            else:
                self.send_json({"ok": True, "tool": tool})
            return
        if path == "/api/agent/providers":
            from agent.config import list_presets
            self.send_json({"ok": True, "data": list_presets()})
            return
        if path == "/api/agent/config":
            from agent.config import ConfigStore
            try:
                self.send_json({"ok": True, "data": ConfigStore().public_config()})
            except Exception as exc:
                self.send_agent_exception(exc)
            return
        if path.startswith("/api/"):
            self.send_error_json("接口不存在：%s" % path, 404)
            return

        # 静态资源
        rel = path.lstrip("/") or "index.html"
        target = (WEB_DIR / rel).resolve()
        if _is_subpath(target, WEB_DIR) and target.is_file():
            cache = "/assets/" in path
            self.send_file(target, cache=cache)
            return
        # SPA 回退
        index = WEB_DIR / "index.html"
        if index.is_file():
            self.send_file(index)
            return
        self.send_error_json("前端尚未构建，请先执行 npm run build", 404)

    def do_POST(self):
        """处理 POST 请求。"""
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/launch":
            body = self.read_body()
            tool = find_tool(body.get("id", ""))
            if not tool:
                self.send_error_json("未找到工具", 404)
                return
            result = launch_tool(tool, dry_run=bool(body.get("dry")))
            self.send_json(result, 200 if result.get("ok") else 400)
            return

        if path == "/api/reveal":
            body = self.read_body()
            tool = find_tool(body.get("id", ""))
            if not tool:
                self.send_error_json("未找到工具", 404)
                return
            result = reveal_tool(tool)
            self.send_json(result, 200 if result.get("ok") else 400)
            return

        if path == "/api/rescan":
            self.send_json(rescan_tools())
            return

        if path == "/api/agent/config":
            from agent.config import ConfigStore
            try:
                self.send_json({"ok": True, "data": ConfigStore().update(self.read_body())})
            except Exception as exc:
                self.send_agent_exception(exc)
            return

        if path == "/api/agent/chat":
            from agent.client import AgentClient
            try:
                self.send_json({"ok": True, "data": AgentClient().chat(self.read_body())})
            except Exception as exc:
                self.send_agent_exception(exc)
            return

        self.send_error_json("接口不存在：%s" % path, 404)


# ---------------------------------------------------------------------------
# 启动入口
# ---------------------------------------------------------------------------

def find_free_port(host: str, start: int) -> int:
    """从 start 开始寻找可用端口。"""
    for port in range(start, start + 50):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((host, port))
                return port
            except OSError:
                continue
    raise RuntimeError("未找到可用端口")


def main():
    """解析参数并启动 HTTP 服务。"""
    global SERVER_PORT
    parser = argparse.ArgumentParser(description="离火平台")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址")
    parser.add_argument("--port", type=int, default=8848, help="起始端口")
    parser.add_argument("--no-browser", action="store_true", help="不自动打开浏览器")
    args = parser.parse_args()

    # 首次运行时若目录不存在则自动构建（独立版优先使用随包清单）
    if not CATALOG_FILE.is_file() and not BUNDLED_CATALOG_FILE.is_file():
        try:
            from catalog.build_catalog import build
            CATALOG_DIR.mkdir(parents=True, exist_ok=True)
            build(root=ROOT_DIR, output=CATALOG_FILE)
            print("已自动生成工具目录")
        except Exception as exc:
            print("工具目录生成失败：%s" % exc)

    port = find_free_port(args.host, args.port)
    SERVER_PORT = port
    server = ThreadingHTTPServer((args.host, port), ToolboxHandler)
    url = "http://%s:%d" % (args.host, port)
    catalog = load_catalog(force=True)

    print("=" * 58)
    print(" 离火平台 v1.2")
    print(" 工具根目录 : %s" % ROOT_DIR)
    print(" 数据目录   : %s" % DATA_DIR)
    print(" 工具数量   : %d（可启动 %d）" % (
        catalog["stats"]["total"], catalog["stats"]["available"]))
    print(" 访问地址   : %s" % url)
    print(" 停止服务   : Ctrl + C")
    print("=" * 58)

    if not args.no_browser:
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在停止服务...")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
