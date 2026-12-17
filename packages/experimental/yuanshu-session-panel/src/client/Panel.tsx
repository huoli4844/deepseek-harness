/** 原文件右栏展示：完整保留内容和三维交互，在隔离 iframe 中运行原型数据，不访问业务后台。 */
import type { PanelViewModel } from './model.ts'
import type { ActivityTrajectorySelector } from './activity/model.ts'
import type { MentionMessage } from './ontology-flow/mentions.ts'
import { ReferenceFrame } from './ReferenceFrame.tsx'

/** 使用用户提供的右侧面板原型，保持与宿主会话接口兼容；本体检索开关与 SOP 跳转透传给隔离面板。 */
export function Panel({ value, turnMessages, useTrajectory, flowFilesEnabled, onFlowFilesChange, onOpenOntologyFlow }: {
  readonly value: PanelViewModel
  readonly turnMessages?: readonly MentionMessage[] | undefined
  readonly useTrajectory?: ActivityTrajectorySelector | undefined
  readonly flowFilesEnabled: boolean
  readonly onFlowFilesChange: (enabled: boolean) => void
  readonly onOpenOntologyFlow?: ((flowTitle: string, nodeName: string) => void) | undefined
}) {
  return <ReferenceFrame key={value.sessionId} running={value.running} turnMessages={turnMessages}
    useTrajectory={useTrajectory} flowFilesEnabled={flowFilesEnabled} onFlowFilesChange={onFlowFilesChange}
    onOpenOntologyFlow={onOpenOntologyFlow} />
}
