/** 隔离右栏容器：持有 iframe 生命周期，仅同步宿主外观，不授予同源权限。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocaleId, useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ActivityTrajectorySelector } from './activity/model.ts'
import { useActivity } from './activity/use-activity.ts'
import { observePanelActivity, observePanelSopOpen } from './reference/activity.ts'
import { observePanelFlowToggle, pushPanelFlowState } from './reference/flow.ts'
import { referenceDocumentFor } from './reference/document.ts'
import { observePanelTheme } from './reference/theme.ts'
import { observePanelNavigation } from './reference/navigation.ts'
import { OntologyDialog } from './ontology/index.ts'
import type { MentionMessage } from './ontology-flow/mentions.ts'
import css from './panel.module.css'

const EMPTY_MESSAGES: readonly MentionMessage[] = []
const NO_ACTIVE_NODES: ReadonlySet<number> = new Set()

/** 挂载保留原型内容的右栏，同步实际本体触发与隔离面板外观，并转发打开/关闭选择。 */
export function ReferenceFrame({ running = false, turnMessages, useTrajectory, flowFilesEnabled, onFlowFilesChange, onOpenOntologyFlow }: {
  readonly running?: boolean
  readonly turnMessages?: readonly MentionMessage[] | undefined
  readonly useTrajectory?: ActivityTrajectorySelector | undefined
  readonly flowFilesEnabled: boolean
  readonly onFlowFilesChange: (enabled: boolean) => void
  readonly onOpenOntologyFlow?: ((flowTitle: string, nodeName: string) => void) | undefined
}) {
  const t = useLocaleText()
  const localeId = useLocaleId()
  const activity = useActivity(running, turnMessages ?? EMPTY_MESSAGES, useTrajectory, t, localeId)
  const document = useMemo(() => referenceDocumentFor(t, localeId), [t, localeId])
  const frame = useRef<HTMLIFrameElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => { setOpen(false) }, [])
  useEffect(() => {
    if (!frame.current) return
    const stopTheme = observePanelTheme(frame.current)
    const stopNavigation = observePanelNavigation(frame.current, () => { setOpen(true) })
    return () => { stopTheme(); stopNavigation() }
  }, [])
  useEffect(() => frame.current && onOpenOntologyFlow
    ? observePanelSopOpen(frame.current, onOpenOntologyFlow) : undefined, [onOpenOntologyFlow])
  useEffect(() => frame.current ? observePanelActivity(frame.current, activity, flowFilesEnabled, t) : undefined,
    [activity, flowFilesEnabled, t, localeId])
  useEffect(() => frame.current ? observePanelFlowToggle(frame.current, onFlowFilesChange) : undefined,
    [onFlowFilesChange])
  useEffect(() => frame.current ? pushPanelFlowState(frame.current, flowFilesEnabled) : undefined,
    [flowFilesEnabled])
  return <>
    <iframe ref={frame} className={css.reference} title={t('reference.iframeTitle')}
      sandbox="allow-scripts" srcDoc={document} />
    {open && <OntologyDialog onClose={close} activeNodes={activity.activeNodes ?? NO_ACTIVE_NODES}
      activeNames={activity.entities} flowGraph={activity.flowGraph} messages={turnMessages} />}
  </>
}
