# -*- mode: python ; coding: utf-8 -*-
"""离火独立版 PyInstaller 打包配置。

由 build.py 调用；直接执行 `pyinstaller platform/packaging/lihuo.spec` 也可使用。
产物为单文件可执行程序：内置 Python 运行时、前端静态资源与工具目录基线清单。
"""

import os
from pathlib import Path

# build.py 会注入 spec 所在目录；单独调用 pyinstaller 时回退到 SPECPATH
_spec_dir = os.environ.get("LIHUO_SPEC_DIR")
if not _spec_dir:
    try:
        _spec_dir = SPECPATH  # noqa: F821  PyInstaller 注入的全局变量
    except NameError:
        _spec_dir = os.getcwd()

PACKAGING_DIR = Path(_spec_dir).resolve()
PLATFORM_DIR = PACKAGING_DIR.parent

# 仅打包运行必需资源，避免把第三方工具、运行时与源码缓存带入产物
a = Analysis(
    [str(PLATFORM_DIR / "server.py")],
    pathex=[str(PLATFORM_DIR)],
    binaries=[],
    datas=[
        (str(PLATFORM_DIR / "web"), "web"),
        (str(PLATFORM_DIR / "catalog" / "tools.json"), "catalog"),
    ],
    hiddenimports=[
        # server.py 内部为延迟导入，静态分析无法自动发现，显式声明
        "agent.client",
        "agent.config",
        "agent.errors",
        "agent.providers",
        "agent.schema",
        "catalog.build_catalog",
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter"],
    noarchive=False,
    optimize=0,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="Lihuo",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
