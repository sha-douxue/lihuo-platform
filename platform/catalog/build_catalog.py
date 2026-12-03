# -*- coding: utf-8 -*-
"""工具目录构建器。

将人工整理的精品工具清单与自动发现的脚本/在线资源合并，生成 tools.json。
运行方式：python catalog/build_catalog.py
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CATALOG_DIR = Path(__file__).resolve().parent
OUTPUT = CATALOG_DIR / "tools.json"

# 分类定义：id、名称、图标、主题色、简介
CATEGORIES = [
    {"id": "recon", "name": "信息收集", "icon": "radar", "color": "#38bdf8",
     "desc": "端口扫描、目录爆破、资产发现"},
    {"id": "web", "name": "Web 安全", "icon": "globe", "color": "#a78bfa",
     "desc": "抓包改包、漏洞扫描、WebShell、注入"},
    {"id": "crypto", "name": "密码与编码", "icon": "key", "color": "#f472b6",
     "desc": "密码学、编码解码、CTF 编码工具"},
    {"id": "stego", "name": "隐写分析", "icon": "image", "color": "#34d399",
     "desc": "图片/音频/文件隐写检测与提取"},
    {"id": "forensics", "name": "取证分析", "icon": "search", "color": "#fbbf24",
     "desc": "流量、内存、文件与凭据取证"},
    {"id": "reverse", "name": "逆向工程", "icon": "cpu", "color": "#60a5fa",
     "desc": "IDA、反编译、Android 逆向"},
    {"id": "crack", "name": "密码破解", "icon": "unlock", "color": "#f87171",
     "desc": "压缩包与哈希密码恢复"},
    {"id": "file", "name": "文件处理", "icon": "folder", "color": "#22d3ee",
     "desc": "资源提取、文本查找与替换"},
    {"id": "contest", "name": "竞赛实战", "icon": "trophy", "color": "#facc15",
     "desc": "AWD 工具与竞赛脚本"},
    {"id": "env", "name": "环境与服务", "icon": "server", "color": "#4ade80",
     "desc": "Web 环境、数据库、Git 等基础设施"},
    {"id": "wireless", "name": "无线与硬件", "icon": "wifi", "color": "#c084fc",
     "desc": "无线审计、硬件 IO 分析"},
    {"id": "online", "name": "在线资源", "icon": "link", "color": "#94a3b8",
     "desc": "在线工具与训练平台"},
    {"id": "media", "name": "多媒体", "icon": "music", "color": "#fb923c",
     "desc": "音频编辑与频谱分析"},
    {"id": "other", "name": "其他工具", "icon": "package", "color": "#64748b",
     "desc": "扩展工具与自动发现项"},
]

# 人工整理的工具清单
# 字段：id|名称|分类|相对路径|类型|说明|标签|标记
# 标记：t=需要终端窗口  j=依赖 Java  p=依赖 Python
CURATED = """
nmap|Nmap 端口扫描|recon|端口扫描/nmap-6.25/nmap.exe|exe|经典网络端口与服务识别扫描器|端口,扫描,服务识别|t
yujian15|御剑 1.5 后台扫描|recon|御剑1.5/New御剑1.5.exe|exe|后台目录扫描与指纹识别工具|目录扫描,后台|0
yujian_scan|御剑后台扫描珍藏版|recon|御剑后台扫描珍藏版/御剑后台扫描工具.exe|exe|后台路径爆破与指纹识别|目录扫描,后台|0
yujian_crawler|御剑网站爬虫|recon|网站爬虫/yujian/御剑1.5.exe|exe|御剑网站爬虫版本|爬虫,信息收集|0
fastresolver|FastResolver 主机解析|recon|注入工具/fastresolver/FastResolver.exe|exe|批量 IP 与主机名互查|DNS,主机名|0
burp|Burp Suite Pro 1.5.18|web|漏洞利用/burpsuite_pro_v1.5.18/BurpLoader.jar|jar|Web 渗透代理与抓包改包工具|抓包,代理,渗透|j
awvs|Acunetix AWVS|web|漏洞扫描/AWVS/wvs.exe|exe|Web 漏洞扫描器|漏洞扫描,Web|0
wvs|WVS 1.24|web|漏洞扫描/WVS 1.24.121/WVS 1.24.121.exe|exe|经典 Web 漏洞扫描器|漏洞扫描,Web|0
yakit|Yakit 安全平台|web|漏洞扫描/yakit/Yakit.exe|exe|国产综合安全测试平台|安全测试,综合|0
antsword|蚁剑 AntSword|web|蚁剑/AntSword-Loader-v4.0.3-win32-x64/AntSword.exe|exe|WebShell 管理客户端|WebShell,管理|0
sqlmap|SQLMap 注入检测|web|sqlmap/sqlmap.py|py|自动化 SQL 注入检测与利用|SQL注入,自动化|tp
sqlmap_mp|SQLMap 备选副本|web|sqlMP/sqlmap.py|py|SQL 注入检测工具副本|SQL注入|tp
githack|GitHack 源码泄露|web|GitHack-master/GitHack.py|py|检测 .git 源码泄露并还原|源码泄露,Git|tp
ds_store_exp|DS_Store 泄露利用|web|ds_store_exp-master/ds_store_exp.py|py|DS_Store 文件泄露利用|源码泄露,DS_Store|tp
teleport|Teleport Ultra 爬虫|web|网站爬虫/Teleport Ultra/ultra.exe|exe|整站镜像与网站爬虫|爬虫,镜像|0
phpstudy|phpStudy Pro|web|phpstudy/phpstudy_pro/COM/phpstudy_pro.exe|exe|一键搭建 PHP/MySQL 运行环境|环境,PHP,MySQL|0
hfs|HFS 文件服务器|web|服务器架设/HFS/hfs.exe|exe|轻量 HTTP 文件共享服务器|HTTP,文件共享|0
suibo74|随波逐流 CTF 编码工具 V7.4|crypto|随波逐流/[随波逐流]CTF编码工具 V7.4_20260708.exe|exe|国产 CTF 编码解码加解密全家桶|编码,解码,加解密|0
suibo73|随波逐流 CTF 编码工具 V7.3|crypto|随波逐流/[随波逐流]CTF编码工具 V7.3 20260506/[随波逐流]CTF编码工具 V7.3 20260506.exe|exe|CTF 编码工具 V7.3 版本|编码,解码|0
suibo_qr|随波逐流 二维码识别 V2.0|crypto|随波逐流/[随波逐流]二维码识别工具V2.0 20250710/[随波逐流]二维码识别工具V2.0 20250710.exe|exe|二维码识别与解码工具|二维码,识别|0
ctf_tools|CTF-Tools v1.2.5|crypto|编码解码/CTF-Tools-v1.2.5/CTF-Tools/CTF-Tools.exe|exe|集成式 CTF 编解码工具集|综合,CTF|0
ctf_crack|CTFcrack 编码破解|crypto|编码解码/CTFcryptoCrack/run.bat|bat|Java 编写的 CTF 编码破解工具|编码,破解|j
stegsolve|StegSolve 图片分析|crypto|编码解码/Stegsolve.jar|jar|经典图片隐写分析工具|隐写,图片|j
ascii_swap|ASCII 码随心换|crypto|编码解码/ASCII码随心换v3.0.0.1.exe|exe|ASCII 与进制快速转换|ASCII,进制|0
codeview|CodeView 乱码查看器|crypto|编码解码/CodeView v2.22[乱码查看器].exe|exe|多编码文本查看与转换|编码,乱码|0
caesar_fence|凯撒/栅栏密码转换|crypto|编码解码/凯撒-栅栏密码转换.exe|exe|凯撒与栅栏密码加解密|凯撒,栅栏|0
xiaokui|小葵编码工具|crypto|编码解码/小葵.exe|exe|轻量编码转换工具|编码|0
watermark|WaterMark 水印工具|crypto|编码解码/WaterMark.exe|exe|文本与图片水印处理|水印|0
tool_exe|编码解码 tool.exe|crypto|编码解码/tool.exe|exe|编码解码综合小工具|编码|0
converter|Converter 编码转换|crypto|编码解码/Converter/Converter.exe|exe|编码转换工具|编码|0
textforever|TextForever 文本处理|crypto|编码解码/TextForever/TextForever.exe|exe|文本编码转换与处理|编码,文本|0
superdic|SuperDic 字典生成|crypto|编码解码/加密解密/superdic.exe|exe|社工字典生成工具|字典,社工|0
rsatool|RSATool 参数分析|crypto|密码学/RSATools/RSATool.exe|exe|RSA 参数分析与计算|RSA,密码学|0
rsatool2|RSATool2 v17|crypto|密码学/RSATool2v17.exe|exe|RSA 工具 v17|RSA|0
stegsolve_hide|StegSolve 隐写版|stego|信息隐藏/Stegsolve/run.bat|bat|图片隐写分析（信息隐藏目录版）|隐写,图片|j
steghide|Steghide|stego|信息隐藏/steghide/steghide.exe|exe|JPEG/BMP 隐写嵌入与提取|隐写,JPEG|t
f5|F5 隐写提取|stego|信息隐藏/f5/f5.jar|jar|F5 JPEG 隐写提取工具|隐写,JPEG|tj
jphide|JPHide/JPSeek|stego|信息隐藏/jphs05/Jphswin.exe|exe|JPEG 隐写嵌入与检测|隐写,JPEG|0
lsb_hide|LSB_hide|stego|信息隐藏/LSB_hide/LSB_hide.exe|exe|LSB 最低有效位隐写|隐写,LSB|0
pngcheck|pngcheck|stego|信息隐藏/pngcheck/pngcheck.exe|exe|PNG 文件结构校验|PNG,校验|t
snow|Snow 文本隐写|stego|信息隐藏/snow/SNOW.EXE|exe|空格隐写嵌入与提取|隐写,空格|t
bftools|Bftools 盲水印|stego|信息隐藏/bftools/bftools.exe|exe|图片盲水印处理|盲水印,图片|0
stegdetect|StegDetect|stego|信息隐藏/stegdetect-0.4-for-Windows/stegdetect.exe|exe|JPEG 隐写检测|隐写,检测|t
wbstego|wbStego4.3|stego|信息隐藏/wbStego4.3open/wbStego4.3open.exe|exe|多格式隐写工具|隐写|0
mp3stego_enc|MP3Stego 编码|stego|信息隐藏/MP3Stego_1_1_18/MP3Stego/MP3StegoEncode.exe|exe|MP3 音频隐写嵌入|音频隐写,MP3|t
mp3stego_dec|MP3Stego 解码|stego|信息隐藏/MP3Stego_1_1_18/MP3Stego/MP3StegoDecode.exe|exe|MP3 音频隐写提取|音频隐写,MP3|t
ntfsinfo|NTFSInfo|stego|信息隐藏/NTFSInfo/NTFSInfo.exe|exe|NTFS 数据流信息查看|NTFS,数据流|t
dd|dd for Windows|stego|信息隐藏/dd/dd.exe|exe|磁盘与文件块复制转换|dd,取证|t
sonic|Sonic Visualiser|stego|信息隐藏/sonic-visualiser-2.5/Sonic Visualiser.exe|exe|音频频谱可视化分析|音频,频谱|0
wireshark|Wireshark|forensics|wireshark/Wireshark.exe|exe|网络流量协议分析|流量,抓包|0
wireshark_portable|Wireshark Portable|forensics|流量分析/WiresharkPortable/WiresharkPortable.exe|exe|便携版 Wireshark|流量|0
networkminer|NetworkMiner 2.0|forensics|流量分析/NetworkMiner_2-0/NetworkMiner.exe|exe|网络取证与文件还原|流量,取证|0
socketsniff|SocketSniff|forensics|流量分析/socketsniff/SocketSniff.exe|exe|进程 Socket 通信监视|流量,监视|0
spdebugger|SimpleProgramDebugger|forensics|内存分析/simpleprogramdebugger-x64/SimpleProgramDebugger.exe|exe|进程调试输出监视|调试,内存|0
dllexp|DLL Export Viewer|forensics|内存分析/dllexp/dllexp.exe|exe|DLL 导出函数查看|DLL,逆向|0
diffimg|DiffImg 图片比对|forensics|文件比对/diffimg_cn/diffimg.exe|exe|图片差异比对|图片,比对|0
wirelesskeyview|WirelessKeyView|forensics|密码工具/wirelesskeyview-x64/WirelessKeyView.exe|exe|导出本机无线密码|无线,凭据|0
chromepass|ChromePass|forensics|密码工具/chromepass/ChromePass.exe|exe|导出 Chrome 保存的密码|浏览器,凭据|0
mailpv|MailPassView|forensics|密码工具/mailpv/mailpv.exe|exe|导出邮件客户端密码|邮件,凭据|0
routerpassview|RouterPassView|forensics|密码工具/routerpassview/RouterPassView.exe|exe|导出路由器配置密码|路由器,凭据|0
sniffpass|SniffPass|forensics|密码工具/sniffpass-x64/SniffPass.exe|exe|网络密码嗅探|嗅探,凭据|0
vncpassview|VNCPassView|forensics|密码工具/vncpassview/VNCPassView.exe|exe|导出 VNC 密码|VNC,凭据|0
ida64|IDA Pro 7.0 (64 位)|reverse|IDA_Pro_v7.0_Portable/ida64.exe|exe|业界标准反汇编与逆向分析|反汇编,逆向|0
ida32|IDA Pro 7.0 (32 位)|reverse|IDA_Pro_v7.0_Portable/ida.exe|exe|IDA 32 位版本|反汇编,逆向|0
ida66|IDA Pro 6.6|reverse|逆向综合/IDAPro6.6/idaq.exe|exe|经典 IDA 6.6 版本|反汇编,逆向|0
e010|010 Editor|reverse|010editor/010Editor.exe|exe|十六进制编辑器与模板解析|十六进制,编辑器|0
pycharm|PyCharm 2026.1.2|reverse|pycharm/PyCharm 2026.1.2/bin/pycharm64.exe|exe|Python 集成开发环境|Python,IDE|0
apkide|ApkIDE 少月版|reverse|安卓逆向/apkide/ApkIDE少月版.exe|exe|APK 反编译与修改|APK,反编译|0
jdgui|JD-GUI|reverse|安卓逆向/jd-gui-windows-1.4.0/jd-gui.exe|exe|Java 反编译查看器|Java,反编译|0
jeb|JEB 1.5|reverse|安卓逆向/jeb-1.5.201404100_modified_by_scz(20140711)/64-bits/jeb_wincon.bat|bat|Android 逆向分析平台|Android,逆向|j
dex2jar|dex2jar|reverse|安卓逆向/dex2jar/d2j-dex2jar.bat|bat|DEX 转 JAR 工具|Android,DEX|tj
winhex|WinHex 17.8|reverse|winhex17.8/WinHex/WinHex.exe|exe|十六进制编辑器|十六进制|0
androidkiller|AndroidKiller v1.3.1|reverse|安卓逆向/AndroidKiller_v1.3.1/AndroidKiller.exe|exe|APK 逆向集成工具|Android,APK|0
archpr|ARCHPR 压缩包恢复|crack|暴力破解/ARCHPR/ARCHPR.exe|exe|ZIP/RAR 压缩包密码恢复|压缩包,破解|0
sevenzip_cracker|7zCracker|crack|暴力破解/7zcracker/7zcracker.exe|exe|7z 压缩包密码破解|压缩包,破解|0
ziperello|Ziperello|crack|暴力破解/Ziperello/Ziperello.exe|exe|ZIP 密码恢复|ZIP,破解|0
arpr|ARPR 压缩包破解|crack|rar_kack/ARPR.EXE|exe|RAR 密码恢复|RAR,破解|0
hashcat|Hashcat 3.6|crack|编码解码/md5解密工具/hashcat-3.6.0/hashcat64.exe|exe|GPU 哈希破解工具|哈希,破解|t
reshacker|Resource Hacker|file|资源提取/ResHacker/ResHacker.exe|exe|PE 资源查看与编辑|资源,PE|0
resourcesextract|ResourcesExtract|file|资源提取/resourcesextract-x64/ResourcesExtract.exe|exe|从 PE 提取资源文件|资源提取|0
dotnetres|DotNetResourcesExtract|file|资源提取/dotnetresourcesextract/DotNetResourcesExtract.exe|exe|提取 .NET 程序资源|资源,.NET|0
multiextractor|MultiExtractor|file|资源提取/MultiExtractor/MultiExtractor.exe|exe|多格式资源提取|资源提取|0
extractor|Extractor 2.5|file|资源提取/Extractor2.5/Extractor.exe|exe|文件资源提取|资源提取|0
resbuild|ResBuild|file|资源提取/ResBuild/ResBuild.exe|exe|资源重建工具|资源|0
resxplor|Resxplor|file|资源提取/Resxplorcn/Resxplor,1.exe|exe|资源查看器|资源|0
fileseek|FileSeek|file|文本处理/FileSeek/FileSeek.exe|exe|文件内容快速搜索|搜索,文本|0
findstr|FindStr 字符串查找|file|文本处理/FindStr/Findstr.exe|exe|字符串查找工具|查找,文本|0
strreplace|字符串查找替换|file|文本处理/字符串查找替换/字符串查找替换.exe|exe|批量字符串查找替换|文本,替换|0
awd_h1m|AWD-H1M-PRO|contest|攻防对抗/awd-h1m-pro/awd-h1m-pro.exe|exe|AWD 攻防自动化辅助|AWD,攻防|0
navicat|Navicat Premium 15|env|综合工具/Navicat Premium 15/navicat.exe|exe|数据库管理客户端|数据库,MySQL|0
hash_tool|Hash 1.0.4|env|综合工具/hash/Hash_1.0.4_2.exe|exe|文件哈希计算工具|哈希|0
git_bash|Git Bash|env|综合工具/Git/Git/git-bash.exe|exe|Git 命令行环境|Git,终端|0
clean|CleanAfterMe|env|综合工具/cleanafterme/CleanAfterMe.exe|exe|系统痕迹清理|痕迹清理|0
ewsa|EWSA 无线审计|wireless|无线安全/EWSA/EWSA.exe|exe|无线网络密码审计|无线,审计|0
deviceio|DeviceIOView|wireless|硬件安全/deviceioview-x64/DeviceIOView.exe|exe|设备 IO 控制监视|硬件,驱动|0
audacity|Audacity|media|音频/Audacity/audacity.exe|exe|音频编辑与频谱分析|音频,编辑|0
lantern|Lantern|other|科学上网/Lantern/lantern.exe|exe|网络加速工具|网络|0
shadowsocks|Shadowsocks|other|科学上网/Shadowsocks/Shadowsocks.exe|exe|代理客户端|代理|0
"""


def slugify(text: str, fallback: str) -> str:
    """将名称转换为合法的 ASCII 标识符，失败时使用备用值。"""
    s = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return s or fallback


def parse_curated() -> list[dict]:
    """解析人工维护的工具清单文本。"""
    tools = []
    seen = set()
    for raw in CURATED.strip().splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split("|")
        if len(parts) < 8:
            continue
        tid, name, cat, rel, kind, desc, tags, flags = parts[:8]
        tid = tid.strip()
        if tid in seen:
            continue
        seen.add(tid)
        tools.append({
            "id": tid,
            "name": name.strip(),
            "category": cat.strip(),
            "path": rel.strip().replace("/", "\\"),
            "kind": kind.strip().lower(),
            "desc": desc.strip(),
            "tags": [t.strip() for t in tags.split(",") if t.strip()],
            "terminal": "t" in flags,
            "needs": [n for n, f in (("java", "j"), ("python", "p")) if f in flags],
            "auto": False,
        })
    return tools


def add_directory_scripts(tools: list[dict], seen_paths: set, seen_ids: set, root: Path | None = None) -> None:
    """把竞赛脚本、在线资源与训练平台批量纳入目录。"""
    base_root = Path(root) if root else ROOT
    groups = [
        ("竞赛脚本", "contest", "py", "py", True, "竞赛脚本"),
        ("在线工具", "online", "url", "url", False, "在线工具"),
        ("训练平台", "online", "url", "url", False, "训练平台"),
    ]
    for folder, cat, kind, ext, terminal, prefix in groups:
        base = base_root / folder
        if not base.is_dir():
            continue
        for index, file in enumerate(sorted(base.glob("*." + ext)), start=1):
            rel = str(file.relative_to(base_root))
            if rel in seen_paths:
                continue
            tid = "%s-%02d" % (slugify(prefix, prefix), index)
            while tid in seen_ids:
                tid += "x"
            desc = {
                "py": "竞赛常用 Python 脚本，点击后在新终端中运行",
                "url": "在线资源：%s" % file.stem,
            }[kind]
            tools.append({
                "id": tid,
                "name": file.stem,
                "category": cat,
                "path": rel,
                "kind": kind,
                "desc": desc,
                "tags": [prefix],
                "terminal": terminal,
                "needs": ["python"] if kind == "py" else [],
                "auto": False,
            })
            seen_paths.add(rel)
            seen_ids.add(tid)


def decorate(tools: list[dict], root: Path | None = None) -> None:
    """补充文件存在性、大小与依赖标记，供前端展示。"""
    base_root = Path(root) if root else ROOT
    for tool in tools:
        target = base_root / str(tool["path"]).replace("\\", "/")
        exists = target.exists()
        tool["exists"] = exists
        tool["size"] = target.stat().st_size if exists and target.is_file() else 0
        tool["missingDeps"] = []
        if "java" in tool["needs"]:
            java = os.environ.get("JAVA_HOME")
            if not (java and (Path(java) / "bin" / "java.exe").exists()) and not _which("java"):
                tool["missingDeps"].append("java")
        if "python" in tool["needs"] and not _which("python") and not _which("py"):
            tool["missingDeps"].append("python")


def _which(name: str) -> bool:
    """检测命令是否存在于 PATH 中。"""
    paths = os.environ.get("PATH", "").split(os.pathsep)
    for p in paths:
        candidate = Path(p) / (name + ".exe")
        if candidate.exists():
            return True
    return False


def build(root: Path | None = None, output: Path | None = None) -> dict:
    """构建并写回 tools.json，返回目录字典。"""
    target_root = Path(root) if root else ROOT
    target_output = Path(output) if output else OUTPUT
    tools = parse_curated()
    seen_paths = {t["path"] for t in tools}
    seen_ids = {t["id"] for t in tools}
    add_directory_scripts(tools, seen_paths, seen_ids, target_root)
    decorate(tools, target_root)

    cat_counts = {}
    for tool in tools:
        cat_counts[tool["category"]] = cat_counts.get(tool["category"], 0) + 1

    categories = []
    for cat in CATEGORIES:
        item = dict(cat)
        item["count"] = cat_counts.get(cat["id"], 0)
        categories.append(item)

    data = {
        "version": 1,
        "generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "root": str(target_root),
        "categories": categories,
        "tools": tools,
    }
    target_output.parent.mkdir(parents=True, exist_ok=True)
    target_output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data


if __name__ == "__main__":
    result = build()
    available = sum(1 for t in result["tools"] if t["exists"])
    print("已生成 %s" % OUTPUT)
    print("工具总数：%d，可启动：%d，分类：%d" % (
        len(result["tools"]), available, len(result["categories"])))
    sys.exit(0)
