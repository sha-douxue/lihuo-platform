# 离火工具集完整性校验与可用性报告

- 生成时间：2026-12-03 15:20:38
- 工具根目录：`E:\CTF工具包`
- 清单文件：`platform/catalog/tools.json`
- 校验方式：文件存在性 + 文件格式 + Python 3 语法 + 启动命令构建 + 抽样实机启动

## 一、结论摘要

| 指标 | 数量 |
| --- | --- |
| 清单工具总数 | 168 |
| 主程序文件存在 | 163 |
| 缺失主程序 | 5 |
| Python 2 运行时兼容异常 | 11 |
| 其他格式异常 | 0 |
| 可正常构建启动命令 | 152 |

> 重要说明：外部提供的“缺失清单”列出了几乎全部 168 个工具，实际核对后只有 5 个主程序缺失。
> 批量误报的原因是独立版把程序所在目录当作工具根目录。现已支持从程序目录向上自动发现现有工具库；
> 把产物放在项目内或工具库子目录时会自动识别，复制到其他位置时仍可通过 `LIHUO_ROOT` 指定工具根目录。

## 二、校验方法

1. 逐项读取清单中的相对路径，检查文件是否存在、是否为目录；
2. 按类型校验文件结构：`.exe` 检查 MZ 头、`.jar` 检查 ZIP 结构、`.lnk` 检查快捷方式头、`.url` 检查 InternetShortcut 标记；
3. `.py` 使用 Python 3 语法解析，识别只能运行在 Python 2 下的脚本（不执行任何工具代码）；
4. 调用平台同一套启动命令构建逻辑，确认可执行文件、Java、Python、批处理命令均可正确生成；
5. 选取少量命令行工具做真实启动抽样，其余 GUI/交互式工具不做批量启动，避免弹出大量窗口、修改系统状态或触发杀毒软件。

## 三、已完成的修复与调整

1. **修复便携 Python 的脚本目录问题**：便携版 Python 的 `python313._pth` 会禁用脚本所在目录自动加入 `sys.path`，
   导致依赖同级 `lib` 目录的脚本启动时报 `ModuleNotFoundError`。已在 [server.py](server.py) 中通过 `-c` 包装器显式补充脚本目录。
   该修复对后续所有 Python 3 脚本工具生效，并已通过 53 项回归测试；SQLMap 已不再报模块缺失，但因其本身仅支持 Python 2，仍无法在 Python 3.13 下运行。
2. **未下载任何第三方主程序**：本次环境中 `nirsoft.net` 官方下载地址不可达；WinHex 为商业授权软件；
   AndroidKiller 无可信官方分发源。为避免引入被篡改文件或盗版软件，未从网盘、论坛或第三方镜像下载替换。
3. **未修改现有可用文件**：163 个已存在工具均保持原路径与目录结构，未做任何移动、改名或覆盖。

## 四、仍存在异常的项

### 4.1 缺失主程序（5 项）

| 名称 | 类型 | 应放置路径 | 说明与获取建议 |
| --- | --- | --- | --- |
| MailPassView | exe | `密码工具/mailpv/mailpv.exe` | NirSoft 免费工具，官方页：https://www.nirsoft.net/utils/mailpv.html |
| RouterPassView | exe | `密码工具/routerpassview/RouterPassView.exe` | NirSoft 免费工具，官方页：https://www.nirsoft.net/utils/router_password_recovery.html |
| VNCPassView | exe | `密码工具/vncpassview/VNCPassView.exe` | NirSoft 免费工具，官方页：https://www.nirsoft.net/utils/vnc_password_recovery.html |
| WinHex 17.8 | exe | `winhex17.8/WinHex/WinHex.exe` | X-Ways 商业软件，需使用已授权版本，官方页：https://www.x-ways.net/winhex/ |
| AndroidKiller v1.3.1 | exe | `安卓逆向/AndroidKiller_v1.3.1/AndroidKiller.exe` | 缺少可信官方分发源，请从原始可信渠道手动补充 |

> 说明：本机安装了火绒安全软件。若上述文件此前存在、后来消失，可能是被安全软件隔离；请在确认文件来源可信后通过隔离区恢复。本次校验未关闭或绕过任何安全软件。

### 4.2 运行时兼容异常（11 项）

| 名称 | 类型 | 路径 | 原因与处理建议 |
| --- | --- | --- | --- |
| SQLMap 注入检测 | py | `sqlmap/sqlmap.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| SQLMap 备选副本 | py | `sqlMP/sqlmap.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| GitHack 源码泄露 | py | `GitHack-master/GitHack.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| DS_Store 泄露利用 | py | `ds_store_exp-master/ds_store_exp.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| crc32 | py | `竞赛脚本/crc32.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| IIS文件上传 | py | `竞赛脚本/IIS文件上传.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| md5 | py | `竞赛脚本/md5.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| md5爆破 | py | `竞赛脚本/md5爆破.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| ssh弱口令加提取flag | py | `竞赛脚本/ssh弱口令加提取flag.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| 正常盲注 | py | `竞赛脚本/正常盲注.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |
| 自动提交flag | py | `竞赛脚本/自动提交flag.py` | 仅支持 Python 2，内置 Python 3.13 无法执行；建议升级为官方 Python 3 版本或补充 Python 2.7 运行环境 |

## 五、抽样实机启动验证

| 工具 | 调用方式 | 结果 |
| --- | --- | --- |
| Nmap 6.25 | `nmap.exe --version` | 通过：`Nmap version 6.25` |
| pngcheck 2.3.0 | `pngcheck.exe` | 通过：输出版本信息 |
| Hashcat 3.6.0 | `hashcat64.exe --version` | 通过：`v3.6.0` |
| Steghide 0.5.1 | `steghide.exe --version` | 通过：`steghide version 0.5.1` |
| Snow | `SNOW.EXE` | 通过：进程正常退出 |
| 内置 Python | `python.exe --version` | 通过：`Python 3.13.7` |
| 内置 Java | `java.exe -version` | 通过：OpenJDK 21.0.11 |
| SQLMap 1.0.8.19 | `python.exe sqlmap.py --version` | 失败：脚本仅支持 Python 2 |

## 六、目录结构与权限

- 163 个已存在工具的相对路径与清单完全一致，未发现路径错位或目录层级变化；
- 所有文件均可正常读取；Windows 下 `.exe` 无需额外的 Unix 执行位；
- `.py`、`.bat`、`.jar`、`.url` 分别由内置 Python、cmd、内置 Java 与系统关联程序打开，不依赖文件执行位；
- 内置运行时状态：`platform/runtime/python/python.exe`（3.13.7）与 `platform/runtime/jre/bin/java.exe`（OpenJDK 21）均存在。

## 七、独立版如何识别现有工具库

把 `Lihuo.exe` 放在工具库根目录或工具库子目录中，程序会自动向上查找 `platform/catalog/tools.json` 并识别现有工具库。
如果产物被复制到其他位置，可手动指定：

```bat
set LIHUO_ROOT=E:\CTF工具包
Lihuo.exe
```

再次打开后工具数量应显示为 168（可启动 163）。

## 八、后续建议

1. 从官方页面手动下载缺失的 3 个 NirSoft 工具，解压后只把对应 `.exe` 放入清单路径，保留原有说明文件；
2. WinHex 请使用已购买的授权版本，不要使用来源不明的破解文件；
3. 如确需运行 SQLMap、GitHack、DS_Store 利用脚本，建议升级到官方 Python 3 版本，或单独准备 Python 2.7 环境；
4. 若安全软件拦截上述工具，请仅在确认文件来源可信后添加白名单，不要全局关闭防护；
5. 重新打包独立版后，建议用 `LIHUO_ROOT` 指向工具库做一次自检，确认工具数量与可启动数量正确。

## 附录：全部 168 项明细

| # | 名称 | 类型 | 相对路径 | 状态 | 备注 |
| --- | --- | --- | --- | --- | --- |
| 1 | Nmap 端口扫描 | exe | `端口扫描/nmap-6.25/nmap.exe` | 正常 | 启动命令可生成 |
| 2 | 御剑 1.5 后台扫描 | exe | `御剑1.5/New御剑1.5.exe` | 正常 | 启动命令可生成 |
| 3 | 御剑后台扫描珍藏版 | exe | `御剑后台扫描珍藏版/御剑后台扫描工具.exe` | 正常 | 启动命令可生成 |
| 4 | 御剑网站爬虫 | exe | `网站爬虫/yujian/御剑1.5.exe` | 正常 | 启动命令可生成 |
| 5 | FastResolver 主机解析 | exe | `注入工具/fastresolver/FastResolver.exe` | 正常 | 启动命令可生成 |
| 6 | Burp Suite Pro 1.5.18 | jar | `漏洞利用/burpsuite_pro_v1.5.18/BurpLoader.jar` | 正常 | 启动命令可生成 |
| 7 | Acunetix AWVS | exe | `漏洞扫描/AWVS/wvs.exe` | 正常 | 启动命令可生成 |
| 8 | WVS 1.24 | exe | `漏洞扫描/WVS 1.24.121/WVS 1.24.121.exe` | 正常 | 启动命令可生成 |
| 9 | Yakit 安全平台 | exe | `漏洞扫描/yakit/Yakit.exe` | 正常 | 启动命令可生成 |
| 10 | 蚁剑 AntSword | exe | `蚁剑/AntSword-Loader-v4.0.3-win32-x64/AntSword.exe` | 正常 | 启动命令可生成 |
| 11 | SQLMap 注入检测 | py | `sqlmap/sqlmap.py` | 运行时异常 | 脚本仅支持 Python 2.6/2.7，启动即主动退出 |
| 12 | SQLMap 备选副本 | py | `sqlMP/sqlmap.py` | 运行时异常 | 脚本仅支持 Python 2.6/2.7，启动即主动退出 |
| 13 | GitHack 源码泄露 | py | `GitHack-master/GitHack.py` | 运行时异常 | 依赖的 lib/common.py 使用 Python 2 异常语法 |
| 14 | DS_Store 泄露利用 | py | `ds_store_exp-master/ds_store_exp.py` | 运行时异常 | Python 2 语法：multiple exception types must be parenthesized |
| 15 | Teleport Ultra 爬虫 | exe | `网站爬虫/Teleport Ultra/ultra.exe` | 正常 | 启动命令可生成 |
| 16 | phpStudy Pro | exe | `phpstudy/phpstudy_pro/COM/phpstudy_pro.exe` | 正常 | 启动命令可生成 |
| 17 | HFS 文件服务器 | exe | `服务器架设/HFS/hfs.exe` | 正常 | 启动命令可生成 |
| 18 | 随波逐流 CTF 编码工具 V7.4 | exe | `随波逐流/[随波逐流]CTF编码工具 V7.4_20260708.exe` | 正常 | 启动命令可生成 |
| 19 | 随波逐流 CTF 编码工具 V7.3 | exe | `随波逐流/[随波逐流]CTF编码工具 V7.3 20260506/[随波逐流]CTF编码工具 V7.3 20260506.exe` | 正常 | 启动命令可生成 |
| 20 | 随波逐流 二维码识别 V2.0 | exe | `随波逐流/[随波逐流]二维码识别工具V2.0 20250710/[随波逐流]二维码识别工具V2.0 20250710.exe` | 正常 | 启动命令可生成 |
| 21 | CTF-Tools v1.2.5 | exe | `编码解码/CTF-Tools-v1.2.5/CTF-Tools/CTF-Tools.exe` | 正常 | 启动命令可生成 |
| 22 | CTFcrack 编码破解 | bat | `编码解码/CTFcryptoCrack/run.bat` | 正常 | 启动命令可生成 |
| 23 | StegSolve 图片分析 | jar | `编码解码/Stegsolve.jar` | 正常 | 启动命令可生成 |
| 24 | ASCII 码随心换 | exe | `编码解码/ASCII码随心换v3.0.0.1.exe` | 正常 | 启动命令可生成 |
| 25 | CodeView 乱码查看器 | exe | `编码解码/CodeView v2.22[乱码查看器].exe` | 正常 | 启动命令可生成 |
| 26 | 凯撒/栅栏密码转换 | exe | `编码解码/凯撒-栅栏密码转换.exe` | 正常 | 启动命令可生成 |
| 27 | 小葵编码工具 | exe | `编码解码/小葵.exe` | 正常 | 启动命令可生成 |
| 28 | WaterMark 水印工具 | exe | `编码解码/WaterMark.exe` | 正常 | 启动命令可生成 |
| 29 | 编码解码 tool.exe | exe | `编码解码/tool.exe` | 正常 | 启动命令可生成 |
| 30 | Converter 编码转换 | exe | `编码解码/Converter/Converter.exe` | 正常 | 启动命令可生成 |
| 31 | TextForever 文本处理 | exe | `编码解码/TextForever/TextForever.exe` | 正常 | 启动命令可生成 |
| 32 | SuperDic 字典生成 | exe | `编码解码/加密解密/superdic.exe` | 正常 | 启动命令可生成 |
| 33 | RSATool 参数分析 | exe | `密码学/RSATools/RSATool.exe` | 正常 | 启动命令可生成 |
| 34 | RSATool2 v17 | exe | `密码学/RSATool2v17.exe` | 正常 | 启动命令可生成 |
| 35 | StegSolve 隐写版 | bat | `信息隐藏/Stegsolve/run.bat` | 正常 | 启动命令可生成 |
| 36 | Steghide | exe | `信息隐藏/steghide/steghide.exe` | 正常 | 启动命令可生成 |
| 37 | F5 隐写提取 | jar | `信息隐藏/f5/f5.jar` | 正常 | 启动命令可生成 |
| 38 | JPHide/JPSeek | exe | `信息隐藏/jphs05/Jphswin.exe` | 正常 | 启动命令可生成 |
| 39 | LSB_hide | exe | `信息隐藏/LSB_hide/LSB_hide.exe` | 正常 | 启动命令可生成 |
| 40 | pngcheck | exe | `信息隐藏/pngcheck/pngcheck.exe` | 正常 | 启动命令可生成 |
| 41 | Snow 文本隐写 | exe | `信息隐藏/snow/SNOW.EXE` | 正常 | 启动命令可生成 |
| 42 | Bftools 盲水印 | exe | `信息隐藏/bftools/bftools.exe` | 正常 | 启动命令可生成 |
| 43 | StegDetect | exe | `信息隐藏/stegdetect-0.4-for-Windows/stegdetect.exe` | 正常 | 启动命令可生成 |
| 44 | wbStego4.3 | exe | `信息隐藏/wbStego4.3open/wbStego4.3open.exe` | 正常 | 启动命令可生成 |
| 45 | MP3Stego 编码 | exe | `信息隐藏/MP3Stego_1_1_18/MP3Stego/MP3StegoEncode.exe` | 正常 | 启动命令可生成 |
| 46 | MP3Stego 解码 | exe | `信息隐藏/MP3Stego_1_1_18/MP3Stego/MP3StegoDecode.exe` | 正常 | 启动命令可生成 |
| 47 | NTFSInfo | exe | `信息隐藏/NTFSInfo/NTFSInfo.exe` | 正常 | 启动命令可生成 |
| 48 | dd for Windows | exe | `信息隐藏/dd/dd.exe` | 正常 | 启动命令可生成 |
| 49 | Sonic Visualiser | exe | `信息隐藏/sonic-visualiser-2.5/Sonic Visualiser.exe` | 正常 | 启动命令可生成 |
| 50 | Wireshark | exe | `wireshark/Wireshark.exe` | 正常 | 启动命令可生成 |
| 51 | Wireshark Portable | exe | `流量分析/WiresharkPortable/WiresharkPortable.exe` | 正常 | 启动命令可生成 |
| 52 | NetworkMiner 2.0 | exe | `流量分析/NetworkMiner_2-0/NetworkMiner.exe` | 正常 | 启动命令可生成 |
| 53 | SocketSniff | exe | `流量分析/socketsniff/SocketSniff.exe` | 正常 | 启动命令可生成 |
| 54 | SimpleProgramDebugger | exe | `内存分析/simpleprogramdebugger-x64/SimpleProgramDebugger.exe` | 正常 | 启动命令可生成 |
| 55 | DLL Export Viewer | exe | `内存分析/dllexp/dllexp.exe` | 正常 | 启动命令可生成 |
| 56 | DiffImg 图片比对 | exe | `文件比对/diffimg_cn/diffimg.exe` | 正常 | 启动命令可生成 |
| 57 | WirelessKeyView | exe | `密码工具/wirelesskeyview-x64/WirelessKeyView.exe` | 正常 | 启动命令可生成 |
| 58 | ChromePass | exe | `密码工具/chromepass/ChromePass.exe` | 正常 | 启动命令可生成 |
| 59 | MailPassView | exe | `密码工具/mailpv/mailpv.exe` | 缺失 | 主程序文件不存在 |
| 60 | RouterPassView | exe | `密码工具/routerpassview/RouterPassView.exe` | 缺失 | 主程序文件不存在 |
| 61 | SniffPass | exe | `密码工具/sniffpass-x64/SniffPass.exe` | 正常 | 启动命令可生成 |
| 62 | VNCPassView | exe | `密码工具/vncpassview/VNCPassView.exe` | 缺失 | 主程序文件不存在 |
| 63 | IDA Pro 7.0 (64 位) | exe | `IDA_Pro_v7.0_Portable/ida64.exe` | 正常 | 启动命令可生成 |
| 64 | IDA Pro 7.0 (32 位) | exe | `IDA_Pro_v7.0_Portable/ida.exe` | 正常 | 启动命令可生成 |
| 65 | IDA Pro 6.6 | exe | `逆向综合/IDAPro6.6/idaq.exe` | 正常 | 启动命令可生成 |
| 66 | 010 Editor | exe | `010editor/010Editor.exe` | 正常 | 启动命令可生成 |
| 67 | PyCharm 2026.1.2 | exe | `pycharm/PyCharm 2026.1.2/bin/pycharm64.exe` | 正常 | 启动命令可生成 |
| 68 | ApkIDE 少月版 | exe | `安卓逆向/apkide/ApkIDE少月版.exe` | 正常 | 启动命令可生成 |
| 69 | JD-GUI | exe | `安卓逆向/jd-gui-windows-1.4.0/jd-gui.exe` | 正常 | 启动命令可生成 |
| 70 | JEB 1.5 | bat | `安卓逆向/jeb-1.5.201404100_modified_by_scz(20140711)/64-bits/jeb_wincon.bat` | 正常 | 启动命令可生成 |
| 71 | dex2jar | bat | `安卓逆向/dex2jar/d2j-dex2jar.bat` | 正常 | 启动命令可生成 |
| 72 | WinHex 17.8 | exe | `winhex17.8/WinHex/WinHex.exe` | 缺失 | 主程序文件不存在 |
| 73 | AndroidKiller v1.3.1 | exe | `安卓逆向/AndroidKiller_v1.3.1/AndroidKiller.exe` | 缺失 | 主程序文件不存在 |
| 74 | ARCHPR 压缩包恢复 | exe | `暴力破解/ARCHPR/ARCHPR.exe` | 正常 | 启动命令可生成 |
| 75 | 7zCracker | exe | `暴力破解/7zcracker/7zcracker.exe` | 正常 | 启动命令可生成 |
| 76 | Ziperello | exe | `暴力破解/Ziperello/Ziperello.exe` | 正常 | 启动命令可生成 |
| 77 | ARPR 压缩包破解 | exe | `rar_kack/ARPR.EXE` | 正常 | 启动命令可生成 |
| 78 | Hashcat 3.6 | exe | `编码解码/md5解密工具/hashcat-3.6.0/hashcat64.exe` | 正常 | 启动命令可生成 |
| 79 | Resource Hacker | exe | `资源提取/ResHacker/ResHacker.exe` | 正常 | 启动命令可生成 |
| 80 | ResourcesExtract | exe | `资源提取/resourcesextract-x64/ResourcesExtract.exe` | 正常 | 启动命令可生成 |
| 81 | DotNetResourcesExtract | exe | `资源提取/dotnetresourcesextract/DotNetResourcesExtract.exe` | 正常 | 启动命令可生成 |
| 82 | MultiExtractor | exe | `资源提取/MultiExtractor/MultiExtractor.exe` | 正常 | 启动命令可生成 |
| 83 | Extractor 2.5 | exe | `资源提取/Extractor2.5/Extractor.exe` | 正常 | 启动命令可生成 |
| 84 | ResBuild | exe | `资源提取/ResBuild/ResBuild.exe` | 正常 | 启动命令可生成 |
| 85 | Resxplor | exe | `资源提取/Resxplorcn/Resxplor,1.exe` | 正常 | 启动命令可生成 |
| 86 | FileSeek | exe | `文本处理/FileSeek/FileSeek.exe` | 正常 | 启动命令可生成 |
| 87 | FindStr 字符串查找 | exe | `文本处理/FindStr/Findstr.exe` | 正常 | 启动命令可生成 |
| 88 | 字符串查找替换 | exe | `文本处理/字符串查找替换/字符串查找替换.exe` | 正常 | 启动命令可生成 |
| 89 | AWD-H1M-PRO | exe | `攻防对抗/awd-h1m-pro/awd-h1m-pro.exe` | 正常 | 启动命令可生成 |
| 90 | Navicat Premium 15 | exe | `综合工具/Navicat Premium 15/navicat.exe` | 正常 | 启动命令可生成 |
| 91 | Hash 1.0.4 | exe | `综合工具/hash/Hash_1.0.4_2.exe` | 正常 | 启动命令可生成 |
| 92 | Git Bash | exe | `综合工具/Git/Git/git-bash.exe` | 正常 | 启动命令可生成 |
| 93 | CleanAfterMe | exe | `综合工具/cleanafterme/CleanAfterMe.exe` | 正常 | 启动命令可生成 |
| 94 | EWSA 无线审计 | exe | `无线安全/EWSA/EWSA.exe` | 正常 | 启动命令可生成 |
| 95 | DeviceIOView | exe | `硬件安全/deviceioview-x64/DeviceIOView.exe` | 正常 | 启动命令可生成 |
| 96 | Audacity | exe | `音频/Audacity/audacity.exe` | 正常 | 启动命令可生成 |
| 97 | Lantern | exe | `科学上网/Lantern/lantern.exe` | 正常 | 启动命令可生成 |
| 98 | Shadowsocks | exe | `科学上网/Shadowsocks/Shadowsocks.exe` | 正常 | 启动命令可生成 |
| 99 | 2进制文本转换ascii | py | `竞赛脚本/2进制文本转换ascii.py` | 正常 | 启动命令可生成 |
| 100 | 4字节16进制转浮点 | py | `竞赛脚本/4字节16进制转浮点.py` | 正常 | 启动命令可生成 |
| 101 | base64异或 | py | `竞赛脚本/base64异或.py` | 正常 | 启动命令可生成 |
| 102 | base64批量加解密 | py | `竞赛脚本/base64批量加解密.py` | 正常 | 启动命令可生成 |
| 103 | base64爬虫 | py | `竞赛脚本/base64爬虫.py` | 正常 | 启动命令可生成 |
| 104 | base64隐写 | py | `竞赛脚本/base64隐写.py` | 正常 | 启动命令可生成 |
| 105 | Base家族加解密 | py | `竞赛脚本/Base家族加解密.py` | 正常 | 启动命令可生成 |
| 106 | base自动连续解密脚本 | py | `竞赛脚本/base自动连续解密脚本.py` | 正常 | 启动命令可生成 |
| 107 | crc32 | py | `竞赛脚本/crc32.py` | 运行时异常 | Python 2 语法：Missing parentheses in call to 'print'. Did you mean print(...)? |
| 108 | crc爆破 | py | `竞赛脚本/crc爆破.py` | 正常 | 启动命令可生成 |
| 109 | ICMP | py | `竞赛脚本/ICMP.py` | 正常 | 启动命令可生成 |
| 110 | ICMP数据包data长度提取 | py | `竞赛脚本/ICMP数据包data长度提取.py` | 正常 | 启动命令可生成 |
| 111 | IIS文件上传 | py | `竞赛脚本/IIS文件上传.py` | 运行时异常 | Python 2 语法：Missing parentheses in call to 'print'. Did you mean print(...)? |
| 112 | md5 | py | `竞赛脚本/md5.py` | 运行时异常 | Python 2 语法：Missing parentheses in call to 'print'. Did you mean print(...)? |
| 113 | md5爆破 | py | `竞赛脚本/md5爆破.py` | 运行时异常 | Python 2 语法：Missing parentheses in call to 'print'. Did you mean print(...)? |
| 114 | sm2 | py | `竞赛脚本/sm2.py` | 正常 | 启动命令可生成 |
| 115 | ssh弱口令加提取flag | py | `竞赛脚本/ssh弱口令加提取flag.py` | 运行时异常 | Python 2 语法：Missing parentheses in call to 'print'. Did you mean print(...)? |
| 116 | TLL隐写 | py | `竞赛脚本/TLL隐写.py` | 正常 | 启动命令可生成 |
| 117 | 一元二次方程 | py | `竞赛脚本/一元二次方程.py` | 正常 | 启动命令可生成 |
| 118 | 字符串统计 | py | `竞赛脚本/字符串统计.py` | 正常 | 启动命令可生成 |
| 119 | 字频统计 | py | `竞赛脚本/字频统计.py` | 正常 | 启动命令可生成 |
| 120 | 正常盲注 | py | `竞赛脚本/正常盲注.py` | 运行时异常 | Python 2 语法：Missing parentheses in call to 'print'. Did you mean print(...)? |
| 121 | 自动提交flag | py | `竞赛脚本/自动提交flag.py` | 运行时异常 | Python 2 语法：invalid character '‘' (U+2018) |
| 122 | 键鼠控制 | py | `竞赛脚本/键鼠控制.py` | 正常 | 启动命令可生成 |
| 123 | 163 QQ社工库 | url | `在线工具/163 QQ社工库.url` | 正常 | 由系统关联程序打开 |
| 124 | 16进制求MD5 | url | `在线工具/16进制求MD5.url` | 正常 | 由系统关联程序打开 |
| 125 | 70SEC社工库 | url | `在线工具/70SEC社工库.url` | 正常 | 由系统关联程序打开 |
| 126 | AAencode | url | `在线工具/AAencode.url` | 正常 | 由系统关联程序打开 |
| 127 | ADFGVX密码 | url | `在线工具/ADFGVX密码.url` | 正常 | 由系统关联程序打开 |
| 128 | AES解密 | url | `在线工具/AES解密.url` | 正常 | 由系统关联程序打开 |
| 129 | ASCII | url | `在线工具/ASCII.url` | 正常 | 由系统关联程序打开 |
| 130 | Base编码解码 | url | `在线工具/Base编码解码.url` | 正常 | 由系统关联程序打开 |
| 131 | CRC32 | url | `在线工具/CRC32.url` | 正常 | 由系统关联程序打开 |
| 132 | C段查询网站 | url | `在线工具/C段查询网站.url` | 正常 | 由系统关联程序打开 |
| 133 | JJencode | url | `在线工具/JJencode.url` | 正常 | 由系统关联程序打开 |
| 134 | JSfuck | url | `在线工具/JSfuck.url` | 正常 | 由系统关联程序打开 |
| 135 | JS加密 | url | `在线工具/JS加密.url` | 正常 | 由系统关联程序打开 |
| 136 | MD5 | url | `在线工具/MD5.url` | 正常 | 由系统关联程序打开 |
| 137 | MIME编码 | url | `在线工具/MIME编码.url` | 正常 | 由系统关联程序打开 |
| 138 | Online Tools | url | `在线工具/Online Tools.url` | 正常 | 由系统关联程序打开 |
| 139 | ROT编码(5 13 18 47) | url | `在线工具/ROT编码(5 13 18 47).url` | 正常 | 由系统关联程序打开 |
| 140 | Serpent加密解密 | url | `在线工具/Serpent加密解密.url` | 正常 | 由系统关联程序打开 |
| 141 | URL编码解码 | url | `在线工具/URL编码解码.url` | 正常 | 由系统关联程序打开 |
| 142 | UUencode | url | `在线工具/UUencode.url` | 正常 | 由系统关联程序打开 |
| 143 | 与佛论禅 | url | `在线工具/与佛论禅.url` | 正常 | 由系统关联程序打开 |
| 144 | 全MD5 | url | `在线工具/全MD5.url` | 正常 | 由系统关联程序打开 |
| 145 | 凯撒密码 | url | `在线工具/凯撒密码.url` | 正常 | 由系统关联程序打开 |
| 146 | 培根密码 | url | `在线工具/培根密码.url` | 正常 | 由系统关联程序打开 |
| 147 | 字符串2进制互转 | url | `在线工具/字符串2进制互转.url` | 正常 | 由系统关联程序打开 |
| 148 | 找回注册网站 | url | `在线工具/找回注册网站.url` | 正常 | 由系统关联程序打开 |
| 149 | 摩尔斯电码 | url | `在线工具/摩尔斯电码.url` | 正常 | 由系统关联程序打开 |
| 150 | 栅栏密码 | url | `在线工具/栅栏密码.url` | 正常 | 由系统关联程序打开 |
| 151 | 盲文在线解密 | url | `在线工具/盲文在线解密.url` | 正常 | 由系统关联程序打开 |
| 152 | 社工精准密码生成 | url | `在线工具/社工精准密码生成.url` | 正常 | 由系统关联程序打开 |
| 153 | 维吉尼亚解密 | url | `在线工具/维吉尼亚解密.url` | 正常 | 由系统关联程序打开 |
| 154 | 草料二维码 | url | `在线工具/草料二维码.url` | 正常 | 由系统关联程序打开 |
| 155 | 词频分析 | url | `在线工具/词频分析.url` | 正常 | 由系统关联程序打开 |
| 156 | 语言加密(将明文加密为各种语言) | url | `在线工具/语言加密(将明文加密为各种语言).url` | 正常 | 由系统关联程序打开 |
| 157 | 进制转换 | url | `在线工具/进制转换.url` | 正常 | 由系统关联程序打开 |
| 158 | 邮件头伪造 | url | `在线工具/邮件头伪造.url` | 正常 | 由系统关联程序打开 |
| 159 | CFF攻防赛 | url | `训练平台/CFF攻防赛.url` | 正常 | 由系统关联程序打开 |
| 160 | i春秋 | url | `训练平台/i春秋.url` | 正常 | 由系统关联程序打开 |
| 161 | JarvisOJ | url | `训练平台/JarvisOJ.url` | 正常 | 由系统关联程序打开 |
| 162 | WeChall | url | `训练平台/WeChall.url` | 正常 | 由系统关联程序打开 |
| 163 | XCTF_OJ | url | `训练平台/XCTF_OJ.url` | 正常 | 由系统关联程序打开 |
| 164 | 南邮网络攻防训练平台 | url | `训练平台/南邮网络攻防训练平台.url` | 正常 | 由系统关联程序打开 |
| 165 | 实验吧 | url | `训练平台/实验吧.url` | 正常 | 由系统关联程序打开 |
| 166 | 山东理工大学OJ平台 | url | `训练平台/山东理工大学OJ平台.url` | 正常 | 由系统关联程序打开 |
| 167 | 极客大挑战 | url | `训练平台/极客大挑战.url` | 正常 | 由系统关联程序打开 |
| 168 | 网络安全实验室 | url | `训练平台/网络安全实验室.url` | 正常 | 由系统关联程序打开 |
