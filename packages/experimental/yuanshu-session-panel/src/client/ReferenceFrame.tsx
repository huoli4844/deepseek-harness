/** 隔离右栏容器：持有 iframe 生命周期，仅同步宿主外观，不授予同源权限。 */
import { useEffect, useRef } from 'react'
import { referenceDocument } from './reference/document.ts'
import { observePanelTheme } from './reference/theme.ts'
import { observePanelNavigation } from './reference/navigation.ts'
import css from './panel.module.css'

/** 挂载保留原型内容的右栏，并在主题或字体变化后同步外观。 */
export function ReferenceFrame() {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    if (!frame.current) return
    const stopTheme = observePanelTheme(frame.current)
    const stopNavigation = observePanelNavigation(frame.current)
    return () => { stopTheme(); stopNavigation() }
  }, [])
  return <iframe ref={frame} className={css.reference} title="元枢工业 AI 大脑运行面板（原型仿真数据）"
    sandbox="allow-scripts" srcDoc={referenceDocument} />
}
