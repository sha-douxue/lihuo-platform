/** 使用帮助视图 */
import { BookOpen, Command, FolderTree, Info, Layers, Rocket, Sparkles } from 'lucide-react'

/** 使用帮助视图组件 */
export function HelpView() {
  return (
    <div className="fade-in">
      <div className="page-head">
        <div>
          <h1 className="page-title">
            使用 <span className="accent">帮助</span>
          </h1>
          <p className="page-desc">
            了解平台能力、快捷操作与扩展方式。所有工具均从当前工具包目录启动，无需额外配置环境变量。
          </p>
        </div>
      </div>

      <div className="help-grid">
        <div className="panel help-card">
          <h3>
            <Rocket size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
            快速开始
          </h3>
          <p>
            双击平台目录中的 <code>启动工具箱.bat</code>，服务会自动选择可用端口并打开浏览器。
            关闭命令行窗口即可停止服务。
          </p>
          <ul className="help-list">
            <li>左侧分类快速筛选工具</li>
            <li>点击卡片查看详情，点击「启动」直接运行</li>
            <li>收藏与最近使用记录保存在浏览器本地</li>
          </ul>
        </div>

        <div className="panel help-card">
          <h3>
            <Command size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
            快捷键
          </h3>
          <ul className="help-list">
            <li><span className="kbd">Ctrl</span> + <span className="kbd">K</span> 聚焦搜索框</li>
            <li><span className="kbd">Esc</span> 关闭工具详情抽屉</li>
            <li><span className="kbd">Enter</span> 在卡片聚焦时打开详情</li>
          </ul>
        </div>

        <div className="panel help-card">
          <h3>
            <Sparkles size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
            AI 助手与工具联动
          </h3>
          <p>
            在「AI 助手」中配置提供商与模型后即可对话。对话页的「快捷调用内置工具」可直接跳转到对应工具，
            无需离开工作流。
          </p>
          <ul className="help-list">
            <li><span className="kbd">/codec</span> 编码解码 · <span className="kbd">/hash</span> 哈希计算</li>
            <li><span className="kbd">/base</span> 进制转换 · <span className="kbd">/text</span> 文本分析 · <span className="kbd">/time</span> 时间戳</li>
            <li>生成中可随时停止，失败可一键重试</li>
          </ul>
        </div>

        <div className="panel help-card">
          <h3>
            <Layers size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
            内置工具
          </h3>
          <p>
            「内置工具」中的编码解码、哈希、进制、文本分析与时间戳转换均在浏览器本地计算，
            不依赖网络，也不会上传任何数据。
          </p>
          <ul className="help-list">
            <li>编码：Base64/Base32/Hex/URL/Unicode/HTML/JS/摩尔斯/培根/栅栏等</li>
            <li>哈希：MD5、SHA-1、SHA-256、SHA-512、CRC32，支持文件</li>
            <li>文本：字符统计、香农熵、词频与十六进制预览</li>
          </ul>
        </div>

        <div className="panel help-card">
          <h3>
            <FolderTree size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
            扩展新工具
          </h3>
          <p>
            平台只收录每个分类下的主工具，不会把主工具目录内部的子程序混入清单。
            需要新增工具时，在 <code>platform/catalog/build_catalog.py</code> 中加入一行主工具记录，
            然后点击顶部「重建清单」即可生效。
          </p>
          <ul className="help-list">
            <li>支持类型：exe、jar、py、bat、url、lnk</li>
            <li>只登记主工具，不扫描工具内部目录</li>
            <li>重建清单不会执行任何工具，仅刷新索引</li>
          </ul>
        </div>

        <div className="panel help-card">
          <h3>
            <Info size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
            运行环境
          </h3>
          <p>
            平台后端仅依赖 Python 标准库，无需 pip 安装任何包。Java 类工具会优先使用平台内置 JRE，
            其次使用系统 <code>JAVA_HOME</code> 或 PATH 中的 Java。
          </p>
          <ul className="help-list">
            <li>Python 脚本使用独立终端窗口运行</li>
            <li>Jar 工具需要 Java 运行时</li>
            <li>在线资源使用系统默认浏览器打开</li>
          </ul>
        </div>

        <div className="panel help-card">
          <h3>
            <BookOpen size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
            技术栈
          </h3>
          <p>
            前端采用 React 19 + TypeScript + Vite 7 + Tailwind CSS 4 构建，后端为零依赖 Python HTTP 服务，
            构建产物随平台一起分发，终端用户无需安装 Node.js。
          </p>
          <ul className="help-list">
            <li>响应式布局，适配桌面与移动端</li>
            <li>工具白名单启动，避免任意命令执行</li>
            <li>服务仅监听 127.0.0.1</li>
          </ul>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="section-title">常见问题</div>
        <div className="detail-row">
          <span className="label">端口被占用</span>
          <span className="value">平台会自动从 8848 开始向后寻找空闲端口，无需手动处理。</span>
        </div>
        <div className="detail-row">
          <span className="label">工具显示缺失</span>
          <span className="value">
            通常是安全软件隔离或解压不完整，请恢复文件后点击顶部刷新；也可用「打开目录」确认实际路径。
          </span>
        </div>
        <div className="detail-row">
          <span className="label">Jar 无法启动</span>
          <span className="value">前往「环境体检」确认 Java 状态，必要时安装 JRE 并重新打开平台。</span>
        </div>
        <div className="detail-row">
          <span className="label">启动无窗口</span>
          <span className="value">部分工具为后台运行，可在任务管理器中查看进程；终端类工具会打开 PowerShell 窗口。</span>
        </div>
      </div>
    </div>
  )
}
