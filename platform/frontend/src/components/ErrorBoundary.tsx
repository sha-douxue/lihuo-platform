/** 全局错误边界：捕获渲染异常，避免整页白屏 */
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/** 错误边界组件 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  /** 捕获子组件树抛出的渲染异常 */
  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  /** 记录异常堆栈，便于定位问题 */
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('界面渲染异常：', error, info.componentStack)
  }

  /** 渲染降级界面或正常内容 */
  render() {
    if (this.state.error) {
      return (
        <div className="crash-screen">
          <div className="panel crash-card">
            <div className="crash-icon"><TriangleAlert size={22} /></div>
            <h2>页面遇到了一点问题</h2>
            <p>异常已被捕获，页面不会白屏。可以重新加载，或返回继续操作。</p>
            <code className="crash-detail">{this.state.error.message}</code>
            <div className="crash-actions">
              <button className="btn primary" onClick={() => window.location.reload()}>
                <RefreshCw size={14} />
                重新加载
              </button>
              <button className="btn" onClick={() => this.setState({ error: null })}>
                返回页面
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
