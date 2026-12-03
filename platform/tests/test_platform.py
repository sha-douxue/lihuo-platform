# -*- coding: utf-8 -*-
"""平台全功能自动化测试。

覆盖：健康检查、工具目录、环境检测、静态资源、SPA 回退、启动命令生成、
错误处理、自检接口与自动发现扫描。运行方式：

    python -m unittest discover -s tests -v
"""

from __future__ import annotations

import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

PLATFORM = Path(__file__).resolve().parents[1]
ROOT = PLATFORM.parent
BUNDLED_PYTHON = PLATFORM / "runtime" / "python" / "python.exe"
DISCOVERED = PLATFORM / "catalog" / "discovered.json"

SERVER_PROC: subprocess.Popen | None = None
BASE_URL = ""
LOG_PATH = ""
DISCOVERED_BACKUP: Path | None = None


def free_port() -> int:
    """获取一个空闲的本地端口。"""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def http_json(path: str, method: str = "GET", payload: dict | None = None, timeout: float = 15):
    """发送 HTTP 请求并解析 JSON，返回 (状态码, 数据)。"""
    data = None
    headers = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(BASE_URL + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read()
            return response.status, json.loads(raw.decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            return exc.code, json.loads(raw.decode("utf-8"))
        except Exception:
            return exc.code, {"raw": raw.decode("utf-8", "ignore")}


def http_text(path: str, timeout: float = 15):
    """发送 GET 请求并返回文本内容与状态码。"""
    try:
        with urllib.request.urlopen(BASE_URL + path, timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", "ignore")


def wait_for_server(seconds: float = 30.0) -> bool:
    """等待服务健康检查通过。"""
    deadline = time.time() + seconds
    while time.time() < deadline:
        try:
            status, data = http_json("/api/health", timeout=2)
            if status == 200 and data.get("ok"):
                return True
        except Exception:
            pass
        if SERVER_PROC and SERVER_PROC.poll() is not None:
            return False
        time.sleep(0.4)
    return False


def setUpModule():
    """启动一个独立的平台服务实例用于测试。"""
    global SERVER_PROC, BASE_URL, LOG_PATH, DISCOVERED_BACKUP
    if DISCOVERED.is_file():
        DISCOVERED_BACKUP = Path(tempfile.gettempdir()) / "ctf_discovered_backup.json"
        shutil.copy2(DISCOVERED, DISCOVERED_BACKUP)

    python = str(BUNDLED_PYTHON) if BUNDLED_PYTHON.is_file() else sys.executable
    port = free_port()
    BASE_URL = "http://127.0.0.1:%d" % port
    log = tempfile.NamedTemporaryFile(prefix="ctf_toolbox_", suffix=".log", delete=False)
    LOG_PATH = log.name
    SERVER_PROC = subprocess.Popen(
        [python, "server.py", "--port", str(port), "--no-browser"],
        cwd=str(PLATFORM),
        stdout=log,
        stderr=subprocess.STDOUT,
    )
    if not wait_for_server():
        log.flush()
        content = Path(LOG_PATH).read_text(encoding="utf-8", errors="ignore")
        raise RuntimeError("服务启动失败，日志：\n%s" % content)


def tearDownModule():
    """停止测试服务并还原自动发现数据。"""
    global SERVER_PROC
    if SERVER_PROC and SERVER_PROC.poll() is None:
        SERVER_PROC.terminate()
        try:
            SERVER_PROC.wait(timeout=8)
        except subprocess.TimeoutExpired:
            SERVER_PROC.kill()
    if DISCOVERED_BACKUP and DISCOVERED_BACKUP.is_file():
        shutil.copy2(DISCOVERED_BACKUP, DISCOVERED)
        DISCOVERED_BACKUP.unlink(missing_ok=True)
    elif DISCOVERED.is_file():
        DISCOVERED.unlink()


class HealthTests(unittest.TestCase):
    """基础接口测试"""

    def test_health(self):
        """健康检查返回 healthy"""
        status, data = http_json("/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["status"], "healthy")
        self.assertIn("version", data)

    def test_unknown_api_returns_404(self):
        """未知 API 返回 404 JSON"""
        status, data = http_json("/api/not-exists")
        self.assertEqual(status, 404)
        self.assertFalse(data["ok"])


class CatalogTests(unittest.TestCase):
    """工具目录测试"""

    def test_catalog_structure(self):
        """目录结构完整、ID 唯一、分类引用有效"""
        status, data = http_json("/api/catalog")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(data["tools"]), 100)
        self.assertGreaterEqual(len(data["categories"]), 10)

        ids = [tool["id"] for tool in data["tools"]]
        self.assertEqual(len(ids), len(set(ids)), "工具 ID 存在重复")

        category_ids = {item["id"] for item in data["categories"]}
        for tool in data["tools"]:
            self.assertIn(tool["category"], category_ids, "工具分类无效：%s" % tool["id"])
            self.assertIn("exists", tool)
            self.assertIn("launchable", tool)

    def test_catalog_stats(self):
        """统计信息与实际数据一致"""
        _, data = http_json("/api/catalog")
        stats = data["stats"]
        self.assertEqual(stats["total"], len(data["tools"]))
        self.assertEqual(stats["categories"], len(data["categories"]))
        self.assertEqual(stats["available"] + stats["missing"], stats["total"])
        self.assertGreaterEqual(stats["available"], 100)

    def test_tool_detail(self):
        """工具详情接口可用"""
        status, data = http_json("/api/tool?id=nmap")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["tool"]["id"], "nmap")
        self.assertTrue(data["tool"]["absPath"])

    def test_tool_detail_missing(self):
        """不存在的工具返回 404"""
        status, data = http_json("/api/tool?id=not-a-tool")
        self.assertEqual(status, 404)
        self.assertFalse(data["ok"])


class StaticTests(unittest.TestCase):
    """前端静态资源测试"""

    def test_index_page(self):
        """首页可访问且包含平台标题"""
        status, html = http_text("/")
        self.assertEqual(status, 200)
        self.assertIn("离火", html)
        self.assertIn('id="root"', html)

    def test_spa_fallback(self):
        """前端路由回退到 index.html"""
        status, html = http_text("/tools/reverse")
        self.assertEqual(status, 200)
        self.assertIn('id="root"', html)

    def test_assets_accessible(self):
        """首页引用的 JS/CSS 资源均可访问"""
        _, html = http_text("/")
        assets = re.findall(r'(?:src|href)="(\./assets/[^"]+)"', html)
        self.assertTrue(assets, "未在首页找到构建资源")
        for asset in assets:
            path = "/" + asset.lstrip("./")
            status, _ = http_text(path)
            self.assertEqual(status, 200, "资源不可访问：%s" % path)


class EnvironmentTests(unittest.TestCase):
    """运行环境测试"""

    def test_environment(self):
        """环境检测返回 Python 与 Java 信息"""
        status, data = http_json("/api/environment")
        self.assertEqual(status, 200)
        self.assertEqual(data["os"]["name"], "Windows")
        runtimes = {item["key"]: item for item in data["runtimes"]}
        self.assertIn("python", runtimes)
        self.assertTrue(runtimes["python"]["found"])
        self.assertIn("java", runtimes)
        for key in ("node", "git", "powershell"):
            self.assertIn(key, runtimes)

    def test_bundled_python(self):
        """服务使用内嵌 Python 运行"""
        _, data = http_json("/api/environment")
        runtimes = {item["key"]: item for item in data["runtimes"]}
        python_path = runtimes["python"]["path"].replace("/", "\\").lower()
        if BUNDLED_PYTHON.is_file():
            self.assertIn("runtime\\python", python_path)


class LaunchTests(unittest.TestCase):
    """启动命令生成测试（dry-run，不实际执行）"""

    def test_exe_command(self):
        """exe 工具命令生成正确"""
        status, data = http_json("/api/launch", "POST", {"id": "nmap", "dry": True})
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertIn("nmap.exe", data["command"])

    def test_python_command(self):
        """Python 工具命令包含解释器与脚本"""
        status, data = http_json("/api/launch", "POST", {"id": "sqlmap", "dry": True})
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertIn("sqlmap.py", data["command"])

    def test_jar_command(self):
        """Jar 工具命令包含 java -jar"""
        status, data = http_json("/api/launch", "POST", {"id": "stegsolve", "dry": True})
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"], data.get("message"))
        self.assertIn("-jar", data["command"])

    def test_missing_tool_command(self):
        """缺失文件的工具拒绝启动"""
        status, data = http_json("/api/launch", "POST", {"id": "winhex", "dry": True})
        self.assertEqual(status, 400)
        self.assertFalse(data["ok"])
        self.assertIn("不存在", data["message"])

    def test_unknown_tool(self):
        """未知工具 ID 返回 404"""
        status, data = http_json("/api/launch", "POST", {"id": "unknown-tool"})
        self.assertEqual(status, 404)
        self.assertFalse(data["ok"])


class SelfTestTests(unittest.TestCase):
    """平台自检接口测试"""

    def test_selftest(self):
        """自检全部通过"""
        status, data = http_json("/api/selftest", timeout=60)
        self.assertEqual(status, 200)
        self.assertGreaterEqual(data["total"], 8)
        self.assertEqual(data["passed"], data["total"], json.dumps(data, ensure_ascii=False))
        self.assertTrue(data["ok"])


class RescanTests(unittest.TestCase):
    """自动发现扫描测试"""

    def test_rescan(self):
        """扫描接口可正常执行并返回统计"""
        status, data = http_json("/api/rescan", "POST", {}, timeout=60)
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertIn("added", data)
        self.assertIn("total", data)


class ActualLaunchTests(unittest.TestCase):
    """真实进程启动测试：使用临时 Python 脚本验证启动链路"""

    def test_spawn_python_process(self):
        """实际启动一个本地 Python 探测脚本并确认执行成功"""
        if str(PLATFORM) not in sys.path:
            sys.path.insert(0, str(PLATFORM))
        import server  # 延迟导入，避免影响其他测试

        probe = PLATFORM / "tests" / "_probe_launch.py"
        marker = probe.with_suffix(".ok")
        probe.write_text(
            'from pathlib import Path\n'
            'Path(__file__).with_suffix(".ok").write_text("ok", encoding="utf-8")\n',
            encoding="utf-8",
        )
        try:
            tool = {
                "id": "probe",
                "name": "启动探测",
                "path": "platform/tests/_probe_launch.py",
                "kind": "py",
                "terminal": False,
                "needs": [],
                "args": [],
            }
            result = server.launch_tool(tool)
            self.assertTrue(result["ok"], result.get("message"))
            deadline = time.time() + 8
            while time.time() < deadline and not marker.exists():
                time.sleep(0.1)
            self.assertTrue(marker.exists(), "探测脚本未成功执行")
        finally:
            probe.unlink(missing_ok=True)
            marker.unlink(missing_ok=True)


class AgentApiTests(unittest.TestCase):
    """Agent 接口集成测试"""

    def test_providers_endpoint(self):
        """提供商列表接口返回内置预设"""
        status, data = http_json("/api/agent/providers")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        ids = {item["id"] for item in data["data"]}
        self.assertIn("deepseek", ids)
        self.assertIn("openai", ids)
        self.assertIn("anthropic", ids)

    def test_agent_config_masked(self):
        """配置接口不返回明文密钥"""
        status, data = http_json("/api/agent/config")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertIn("api_key_masked", data["data"])
        self.assertNotIn("api_key", data["data"])
        self.assertIn("provider", data["data"])
        self.assertIn("timeout", data["data"])

    def test_agent_chat_validation(self):
        """空的对话请求返回参数错误"""
        status, data = http_json("/api/agent/chat", "POST", {})
        self.assertEqual(status, 400)
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "VALIDATION_ERROR")

    def test_agent_chat_unknown_provider(self):
        """未知提供商返回配置错误"""
        status, data = http_json(
            "/api/agent/chat",
            "POST",
            {"messages": [{"role": "user", "content": "hi"}], "provider": "not-exists"},
        )
        self.assertEqual(status, 400)
        self.assertFalse(data["ok"])
        self.assertEqual(data["code"], "CONFIG_ERROR")


if __name__ == "__main__":
    unittest.main(verbosity=2)
