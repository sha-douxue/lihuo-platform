#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""离火一键打包脚本。

执行方式（在项目任意位置均可）：

    python platform/packaging/build.py

脚本会自动完成以下流程，无需其他前置或中间步骤：
1. 构建前端（本机存在 Node.js 时）；没有 Node.js 时复用已构建的 web 产物
2. 校验工具目录清单，缺失时自动生成
3. 检查并按需安装 PyInstaller
4. 调用 lihuo.spec 生成单文件可执行程序（内置 Python 运行时）
5. 组装发布目录、启动脚本与 README，并生成压缩包
6. 以最小环境变量启动产物做冒烟验证（可用 --skip-verify 跳过）
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

# ---------------------------------------------------------------------------
# 路径与常量
# ---------------------------------------------------------------------------

PACKAGING_DIR = Path(__file__).resolve().parent
PLATFORM_DIR = PACKAGING_DIR.parent
PROJECT_ROOT = PLATFORM_DIR.parent
RELEASE_DIR = PROJECT_ROOT / "release"
BUILD_DIR = PROJECT_ROOT / "build"

APP_NAME = "Lihuo"
DEFAULT_VERSION = "1.2.0"

OS_NAMES = {"windows": "Windows", "macos": "macOS", "linux": "Linux"}


# ---------------------------------------------------------------------------
# 基础工具
# ---------------------------------------------------------------------------

def log(message: str) -> None:
    """输出带前缀的构建日志。"""
    print("[打包] %s" % message, flush=True)


def run(cmd: list[str], cwd: Path | None = None, env: dict | None = None,
        check: bool = True) -> int:
    """执行外部命令，打印命令内容并在失败时抛出异常。"""
    log("执行：%s" % " ".join(cmd))
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None, env=env)
    if check and proc.returncode != 0:
        raise SystemExit("命令执行失败（退出码 %d）：%s" % (proc.returncode, " ".join(cmd)))
    return proc.returncode


def npm_command(args: list[str]) -> list[str] | None:
    """返回可执行的 npm 命令；Windows 下需要经由 cmd 调用 npm.cmd。"""
    npm = shutil.which("npm")
    if not npm:
        return None
    if os.name == "nt":
        return ["cmd", "/c", npm] + args
    return [npm] + args


def platform_tag() -> str:
    """返回当前系统标识：windows / macos / linux。"""
    if sys.platform.startswith("win"):
        return "windows"
    if sys.platform == "darwin":
        return "macos"
    return "linux"


def arch_tag() -> str:
    """归一化 CPU 架构名称，便于发布目录与压缩包命名。"""
    machine = platform.machine().lower()
    mapping = {
        "amd64": "x64",
        "x86_64": "x64",
        "arm64": "arm64",
        "aarch64": "arm64",
        "i386": "x86",
        "i686": "x86",
        "x86": "x86",
    }
    return mapping.get(machine, machine or "unknown")


def render(text: str, values: dict[str, str]) -> str:
    """替换模板中的 @@KEY@@ 占位符。"""
    for key, value in values.items():
        text = text.replace("@@%s@@" % key, value)
    return text


# ---------------------------------------------------------------------------
# 构建步骤
# ---------------------------------------------------------------------------

def ensure_frontend(skip: bool, rebuild: bool) -> None:
    """构建前端静态资源；缺少 Node.js 时复用已有构建结果。"""
    web_index = PLATFORM_DIR / "web" / "index.html"
    if skip:
        if not web_index.is_file():
            raise SystemExit("已指定 --skip-frontend，但 platform/web/index.html 不存在，无法打包")
        log("已跳过前端构建，复用 %s" % (PLATFORM_DIR / "web"))
        return

    npm = npm_command(["--version"])
    if npm is None:
        if rebuild:
            raise SystemExit("未检测到 Node.js/npm，无法执行前端构建。请安装 Node.js 18+ 后重试")
        if not web_index.is_file():
            raise SystemExit("未检测到 Node.js/npm，且 platform/web 不存在，无法打包")
        log("未检测到 Node.js，复用已构建的前端产物 platform/web")
        return

    frontend = PLATFORM_DIR / "frontend"
    node_modules = frontend / "node_modules"
    if not node_modules.is_dir():
        lock = frontend / "package-lock.json"
        if lock.is_file():
            code = run(npm_command(["ci"]), cwd=frontend, check=False)
            if code != 0:
                log("npm ci 失败，改用 npm install")
                run(npm_command(["install"]), cwd=frontend)
        else:
            run(npm_command(["install"]), cwd=frontend)

    run(npm_command(["run", "build"]), cwd=frontend)
    log("前端构建完成：%s" % (PLATFORM_DIR / "web"))


def ensure_catalog() -> None:
    """确保随包的基线工具清单存在。"""
    catalog_file = PLATFORM_DIR / "catalog" / "tools.json"
    if catalog_file.is_file():
        log("使用已有工具清单：%s" % catalog_file)
        return
    log("工具清单缺失，正在重新生成")
    run([sys.executable, str(PLATFORM_DIR / "catalog" / "build_catalog.py")],
        cwd=str(PLATFORM_DIR))
    if not catalog_file.is_file():
        raise SystemExit("工具清单生成失败：%s" % catalog_file)


def ensure_pyinstaller() -> None:
    """检查 PyInstaller，缺失时按锁定版本自动安装到当前解释器。"""
    try:
        import PyInstaller  # noqa: F401
        log("已检测到 PyInstaller")
        return
    except ImportError:
        pass

    requirement = PACKAGING_DIR / "requirements-build.txt"
    log("未检测到 PyInstaller，正在安装构建依赖")
    run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check",
         "-r", str(requirement)])

    try:
        import PyInstaller  # noqa: F401
    except ImportError as exc:
        raise SystemExit("PyInstaller 安装后仍无法导入：%s" % exc)


def build_binary() -> Path:
    """调用 PyInstaller 生成单文件可执行程序，返回产物路径。"""
    dist_dir = BUILD_DIR / "dist"
    work_dir = BUILD_DIR / "pyinstaller"
    for folder in (dist_dir, work_dir):
        shutil.rmtree(folder, ignore_errors=True)

    env = os.environ.copy()
    env["LIHUO_SPEC_DIR"] = str(PACKAGING_DIR)
    env.pop("PYTHONHOME", None)
    env.pop("PYTHONPATH", None)

    run([
        sys.executable, "-m", "PyInstaller",
        "--noconfirm",
        "--clean",
        "--log-level", "WARN",
        "--distpath", str(dist_dir),
        "--workpath", str(work_dir),
        str(PACKAGING_DIR / "lihuo.spec"),
    ], env=env)

    candidates = [dist_dir / (APP_NAME + ".exe"), dist_dir / APP_NAME]
    for candidate in candidates:
        if candidate.is_file():
            log("可执行程序生成成功：%s" % candidate)
            return candidate
    raise SystemExit("未找到 PyInstaller 产物，请检查上方日志")


def write_text(path: Path, text: str, newline: str | None = None) -> None:
    """按指定换行符写入文本文件，保证 Windows 批处理格式正确。"""
    if newline is not None:
        text = text.replace("\r\n", "\n").replace("\n", newline)
    path.write_text(text, encoding="utf-8", newline="")


def _remove_tree(target: Path) -> None:
    """删除发布目录；若被残留进程锁定，则按路径清理后重试。"""
    if not target.exists():
        return
    shutil.rmtree(target, ignore_errors=True)
    if target.exists():
        exe_name = APP_NAME + (".exe" if os.name == "nt" else "")
        _kill_by_path(target / exe_name)
        time.sleep(1)
        shutil.rmtree(target, ignore_errors=True)


def assemble_release(binary: Path, version: str) -> tuple[Path, Path]:
    """组装发布目录与压缩包，返回 (发布目录, 压缩包路径)。"""
    os_tag = platform_tag()
    arch = arch_tag()
    folder_name = "%s-%s-%s-%s" % (APP_NAME, version, os_tag, arch)
    target = RELEASE_DIR / folder_name
    _remove_tree(target)
    target.mkdir(parents=True)

    exe_name = APP_NAME + (".exe" if os_tag == "windows" else "")
    exe_path = target / exe_name
    shutil.copy2(binary, exe_path)
    if os_tag != "windows":
        os.chmod(exe_path, 0o755)

    values = {
        "VERSION": version,
        "OS_NAME": OS_NAMES.get(os_tag, os_tag),
        "ARCH": arch,
        "EXE": exe_name,
    }
    launchers = PACKAGING_DIR / "launchers"

    if os_tag == "windows":
        text = render((launchers / "启动离火.bat").read_text(encoding="utf-8"), values)
        write_text(target / "启动离火.bat", text, newline="\r\n")
    else:
        text = render((launchers / "start-lihuo.sh").read_text(encoding="utf-8"), values)
        sh_path = target / "start-lihuo.sh"
        write_text(sh_path, text)
        os.chmod(sh_path, 0o755)

        if os_tag == "macos":
            text = render((launchers / "启动离火.command").read_text(encoding="utf-8"), values)
            command_path = target / "启动离火.command"
            write_text(command_path, text)
            os.chmod(command_path, 0o755)

    readme = render((PACKAGING_DIR / "README_release.md").read_text(encoding="utf-8"), values)
    write_text(target / "README.md", readme)

    tools_dir = target / "tools"
    tools_dir.mkdir()
    write_text(tools_dir / "README.txt", (
        "此目录为可选的工具挂载点。\n\n"
        "推荐做法：把 Lihuo 可执行程序放到你现有安全工具包的根目录，让程序与各工具文件夹同级，\n"
        "离火会自动按工具清单中的相对路径识别它们。\n\n"
        "也可以设置环境变量 LIHUO_ROOT 指向任意工具根目录后再启动。\n"
        "详细说明见上一级目录的 README.md 第三节“接入你自己的工具库”。\n"
    ))

    archive_base = RELEASE_DIR / folder_name
    for suffix in (".zip", ".tar.gz"):
        old = Path(str(archive_base) + suffix)
        if old.exists():
            old.unlink()

    if os_tag == "windows":
        archive = shutil.make_archive(str(archive_base), "zip",
                                      root_dir=str(RELEASE_DIR), base_dir=folder_name)
    else:
        archive = shutil.make_archive(str(archive_base), "gztar",
                                      root_dir=str(RELEASE_DIR), base_dir=folder_name)

    log("发布目录：%s" % target)
    log("压缩包：%s" % archive)
    return target, Path(archive)


# ---------------------------------------------------------------------------
# 产物验证
# ---------------------------------------------------------------------------

def _free_port() -> int:
    """获取一个当前空闲的本地端口。"""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _clean_env(data_dir: Path) -> dict[str, str]:
    """构造接近全新系统的环境变量，排除本机开发环境影响。"""
    if os.name == "nt":
        keys = [
            "SystemRoot", "windir", "SystemDrive", "COMSPEC", "PATHEXT",
            "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
            "HOMEDRIVE", "HOMEPATH", "NUMBER_OF_PROCESSORS",
            "PROCESSOR_ARCHITECTURE", "OS",
        ]
        env = {key: os.environ[key] for key in keys if key in os.environ}
        system_root = os.environ.get("SystemRoot", r"C:\Windows")
        env["PATH"] = os.path.join(system_root, "System32") + ";" + system_root
    else:
        env = {"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "HOME": str(data_dir.parent)}
        env["LANG"] = os.environ.get("LANG", "C.UTF-8")

    env["LIHUO_DATA_DIR"] = str(data_dir)
    env.pop("PYTHONHOME", None)
    env.pop("PYTHONPATH", None)
    return env


def _http_get(url: str, timeout: float = 10.0) -> tuple[int, bytes]:
    """发送 GET 请求并返回状态码与响应体。"""
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        return resp.status, resp.read()


def _http_post_json(url: str, payload: dict, timeout: float = 10.0) -> dict:
    """发送 JSON POST 请求并返回解析后的响应。"""
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(url, data=data, method="POST",
                                     headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", "ignore"))


def _kill_by_path(exe_path: Path) -> None:
    """按可执行文件绝对路径清理残留进程，避免单文件程序锁定发布目录。"""
    try:
        if os.name == "nt":
            script = (
                "Get-CimInstance Win32_Process -Filter \"Name='%s'\" | "
                "Where-Object { $_.ExecutablePath -eq '%s' } | "
                "ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
            ) % (exe_path.name, str(exe_path).replace("'", "''"))
            subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
        else:
            subprocess.run(["pkill", "-f", str(exe_path)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
    except Exception:
        pass


def _terminate(proc: subprocess.Popen) -> None:
    """结束验证进程（含 PyInstaller 单文件派生的子进程）。"""
    if proc.poll() is None:
        try:
            if os.name == "nt":
                proc.send_signal(signal.CTRL_BREAK_EVENT)
            else:
                os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
            proc.wait(timeout=8)
        except Exception:
            pass

    if proc.poll() is None:
        try:
            if os.name == "nt":
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            else:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            pass


def verify_release(target_dir: Path) -> bool:
    """以最小环境启动产物并检查核心接口，返回是否通过。"""
    exe = target_dir / (APP_NAME + (".exe" if os.name == "nt" else ""))
    if not exe.is_file():
        log("验证失败：未找到可执行文件 %s" % exe)
        return False

    temp_root = Path(tempfile.mkdtemp(prefix="lihuo-verify-"))
    data_dir = temp_root / "data"
    log_file = temp_root / "server.log"
    port = _free_port()
    base = "http://127.0.0.1:%d" % port
    env = _clean_env(data_dir)

    log("启动产物进行冒烟验证：%s" % exe)
    with open(log_file, "wb") as log_handle:
        kwargs: dict = {
            "cwd": str(target_dir),
            "env": env,
            "stdout": log_handle,
            "stderr": subprocess.STDOUT,
        }
        if os.name == "nt":
            kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
        else:
            kwargs["start_new_session"] = True

        proc = subprocess.Popen(
            [str(exe), "--host", "127.0.0.1", "--port", str(port), "--no-browser"],
            **kwargs,
        )

        failures: list[str] = []
        try:
            ready = False
            deadline = time.time() + 120
            while time.time() < deadline:
                if proc.poll() is not None:
                    break
                try:
                    status, body = _http_get(base + "/api/health", timeout=3)
                    if status == 200 and b"healthy" in body:
                        ready = True
                        break
                except Exception:
                    time.sleep(0.5)

            if not ready:
                failures.append("服务未在 120 秒内就绪")
            else:
                checks = []

                status, body = _http_get(base + "/")
                checks.append(("首页可访问", status == 200 and "离火".encode("utf-8") in body))

                status, body = _http_get(base + "/api/catalog")
                catalog = json.loads(body.decode("utf-8", "ignore"))
                checks.append(("工具目录接口", status == 200 and catalog.get("stats", {}).get("total", 0) > 0))

                status, body = _http_get(base + "/api/environment")
                checks.append(("环境检测接口", status == 200))

                status, body = _http_get(base + "/api/agent/providers")
                providers = json.loads(body.decode("utf-8", "ignore"))
                checks.append(("AI 提供商接口", status == 200 and len(providers.get("data", [])) > 0))

                status, body = _http_get(base + "/api/selftest")
                selftest = json.loads(body.decode("utf-8", "ignore"))
                checks.append(("平台自检", status == 200 and bool(selftest.get("ok"))))

                # 写入配置，验证独立版数据目录与密钥路径正确
                result = _http_post_json(base + "/api/agent/config", {"provider": "deepseek"})
                expected_path = (data_dir / "agent-config.json").resolve()
                configured = Path(str(result.get("data", {}).get("config_path", ""))).resolve()
                checks.append(("配置写入数据目录", result.get("ok") and configured == expected_path))

                for name, ok in checks:
                    log("  验证项 %-12s %s" % (name, "通过" if ok else "失败"))
                    if not ok:
                        failures.append(name)

                if not selftest.get("ok"):
                    for item in selftest.get("checks", []):
                        if not item.get("ok"):
                            log("  自检失败：%s（%s）" % (item.get("name"), item.get("detail")))
        finally:
            _terminate(proc)
            # 兜底清理 PyInstaller 单文件派生并脱离父进程的子进程
            _kill_by_path(exe)

        if failures:
            log("验证未通过：%s" % "、".join(failures))
            try:
                tail = log_file.read_text(encoding="utf-8", errors="ignore").splitlines()[-30:]
                if tail:
                    log("服务日志（最后 30 行）：")
                    for line in tail:
                        print("    " + line, flush=True)
            except Exception:
                pass
            return False

    shutil.rmtree(temp_root, ignore_errors=True)
    log("冒烟验证通过：启动、静态页面、目录、环境、AI 接口、自检与配置写入均正常")
    return True


# ---------------------------------------------------------------------------
# 主流程
# ---------------------------------------------------------------------------

def main() -> None:
    """解析参数并执行完整打包流程。"""
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    parser = argparse.ArgumentParser(description="离火一键打包")
    parser.add_argument("--version", default=DEFAULT_VERSION, help="发布版本号，默认 %s" % DEFAULT_VERSION)
    parser.add_argument("--skip-frontend", action="store_true", help="跳过前端构建，直接复用 platform/web")
    parser.add_argument("--rebuild-frontend", action="store_true", help="强制重新构建前端（需要 Node.js）")
    parser.add_argument("--skip-verify", action="store_true", help="跳过打包后的冒烟验证")
    args = parser.parse_args()

    start = time.time()
    log("项目根目录：%s" % PROJECT_ROOT)
    log("目标平台：%s-%s" % (platform_tag(), arch_tag()))

    ensure_frontend(skip=args.skip_frontend, rebuild=args.rebuild_frontend)
    ensure_catalog()
    ensure_pyinstaller()
    binary = build_binary()
    target_dir, archive = assemble_release(binary, args.version)

    if args.skip_verify:
        log("已跳过冒烟验证")
    elif not verify_release(target_dir):
        raise SystemExit("打包产物验证失败，请根据上方日志修复后重试")

    log("全部完成，用时 %.1f 秒" % (time.time() - start))
    log("发布目录：%s" % target_dir)
    log("分发压缩包：%s" % archive)


if __name__ == "__main__":
    main()
