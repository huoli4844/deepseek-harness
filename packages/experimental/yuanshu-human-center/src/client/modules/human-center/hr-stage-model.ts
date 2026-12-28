/** 人力中心员工全生命周期阶段总览模型：阶段分组、焦点指标、员工时间线详情与助手上下文。 */
import type { HrTabId } from './hr-resource-model.ts'

/** 生命周期阶段键。 */
export type HrStageKey = 'onboarding' | 'probation' | 'regular' | 'changing' | 'exit'

/** 状态色语义。 */
export type HrTone = 'warn' | 'accent' | 'ok' | 'neutral'

/** 焦点指标下钻目标；未配置视图时打开对应单据台账。 */
export interface HrStageFocusTarget {
  readonly tab: HrTabId
  readonly resource?: string | undefined
  readonly view?: string | undefined
  readonly status?: string | undefined
}

/** 顶部焦点指标入口，点击打开对应名单或台账。 */
export interface HrStageFocus {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone: 'warn' | 'neutral'
  readonly stage: HrStageKey
  readonly target: HrStageFocusTarget
}

/** 阶段中的员工/候选人对象及对应详情。 */
export interface HrStagePerson {
  readonly id: string
  readonly title: string
  readonly subtitle: string
  readonly meta: string
  readonly status: string
  readonly statusTone: HrTone
  readonly tags: readonly { readonly label: string; readonly tone: HrTone }[]
  readonly detail: HrObjectDetail
  /** 员工主档标识；存在时可直达员工 360。 */
  readonly employeeKey?: string | undefined
}

/** 详情字段。 */
export interface HrDetailField {
  readonly label: string
  readonly value: string
}

/** 员工时间线节点。 */
export interface HrTimelineStep {
  readonly label: string
  readonly date?: string | undefined
  readonly description: string
  readonly state: 'done' | 'current' | 'todo'
}

/** 详情证据。 */
export interface HrDetailEvidence {
  readonly key: string
  readonly title: string
  readonly meta?: string | undefined
  readonly description: string
}

/** 详情动作：跳转到对应资源页签。 */
export interface HrDetailAction {
  readonly label: string
  readonly tab: HrTabId
  readonly resource?: string | undefined
}

/** 员工或阶段的对象详情。 */
export interface HrObjectDetail {
  readonly title: string
  readonly status: string
  readonly statusTone: HrTone
  readonly meta: string
  readonly facts: readonly HrDetailField[]
  readonly timeline: readonly HrTimelineStep[]
  readonly evidence: readonly HrDetailEvidence[]
  readonly nextStep: string
  readonly assistantContext: string
  readonly assistantPrompts: readonly string[]
  readonly actions: readonly HrDetailAction[]
  /** 员工主档标识；存在时详情面板提供员工 360 入口。 */
  readonly employeeKey?: string | undefined
}

/** 生命周期阶段列。 */
export interface HrStageColumn {
  readonly key: HrStageKey
  readonly label: string
  readonly description: string
  readonly count: string | undefined
  readonly highlight: string
  readonly resource: string
  readonly tab: HrTabId
  readonly people: readonly HrStagePerson[]
  readonly detail: HrObjectDetail
}

/** 人力中心工作台完整投影。 */
export interface HrStageBoard {
  readonly focuses: readonly HrStageFocus[]
  readonly stages: readonly HrStageColumn[]
}
