/** 隔离右栏容器：持有 iframe 生命周期，仅同步宿主外观，不授予同源权限。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useActivity } from './activity/use-activity.ts'
import { observePanelActivity } from './reference/activity.ts'
import { observePanelFlowToggle, pushPanelFlowState } from './reference/flow.ts'
import { referenceDocument } from './reference/document.ts'
import { observePanelTheme } from './reference/theme.ts'
import { observePanelNavigation } from './reference/navigation.ts'
import { OntologyDialog } from './ontology/index.ts'
import css from './panel.module.css'

/** 挂载保留原型内容的右栏，同步外观与本体检索开关，并转发打开/关闭选择。 */
export function ReferenceFrame({ running = false, flowFilesEnabled, onFlowFilesChange }: {
  readonly running?: boolean
  readonly flowFilesEnabled: boolean
  readonly onFlowFilesChange: (enabled: boolean) => void
}) {
  const activity = useActivity(running)
  const frame = useRef<HTMLIFrameElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => { setOpen(false) }, [])
  useEffect(() => {
    if (!frame.current) return
    const stopTheme = observePanelTheme(frame.current)
    const stopNavigation = observePanelNavigation(frame.current, () => { setOpen(true) })
    return () => { stopTheme(); stopNavigation() }
  }, [])
  useEffect(() => frame.current ? observePanelActivity(frame.current, activity, flowFilesEnabled) : undefined,
    [activity, flowFilesEnabled])
  useEffect(() => frame.current ? observePanelFlowToggle(frame.current, onFlowFilesChange) : undefined,
    [onFlowFilesChange])
  useEffect(() => frame.current ? pushPanelFlowState(frame.current, flowFilesEnabled) : undefined,
    [flowFilesEnabled])
  return <>
    <iframe ref={frame} className={css.reference} title="元枢工业 AI 大脑运行面板（原型仿真数据）"
      sandbox="allow-scripts" srcDoc={referenceDocument} />
    {open && <OntologyDialog onClose={close} activeNodes={activity.activeNodes} />}
  </>
}
