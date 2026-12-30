/** 财务工作台待办队列模型：工作项、分组、详情与助手上下文，不依赖界面或网络。 */
import type { FinanceDetailId, FinanceState } from './model.ts'
import type { FinanceProjectFilter } from './finance-projects-model.ts'

/** 财务工作台页签标识（home 为工作台首页），工作项可跳转到对应的二级视图。 */
export type FinanceTabId = 'home' | 'expenditure' | 'budget' | 'documents'

/** 队列筛选键。 */
export type FinanceQueueFilter = 'all' | 'payments' | 'invoices' | 'projects' | 'payroll'

/** 队列时间分组。 */
export type FinanceQueueGroupKey = 'overdue' | 'today' | 'week' | 'follow-up'

/** 工作项详情中的一项字段。 */
export interface FinanceQueueField {
  readonly label: string
  readonly value: string
}

/** 单据链或处理链节点。 */
export interface FinanceQueueStep {
  readonly label: string
  readonly state: 'done' | 'current' | 'pending'
}

/** 工作项关联证据。 */
export interface FinanceQueueEvidence {
  readonly key: string
  readonly title: string
  readonly meta?: string | undefined
  readonly description: string
}

/** 工作项状态色语义。 */
export type FinanceQueueTone = 'warn' | 'accent' | 'neutral' | 'ok'

/** 付款申请写操作目标：保留原始记录编号、状态与金额，缺少编号或状态无法确认时不提供写入口。 */
export interface FinancePaymentTarget {
  readonly recordId?: number | undefined
  readonly code?: string | undefined
  readonly status?: string | undefined
  readonly applyAmount?: number | undefined
  readonly paidAmount?: number | undefined
}

/** 队列中一项可处理的财务工作事项。 */
export interface FinanceWorkItem {
  readonly id: string
  readonly kind: 'payment-pending' | 'payment-approved' | 'invoice-unpaid' | 'project-over' | 'project-incomplete' | 'payroll-pending'
  readonly filter: Exclude<FinanceQueueFilter, 'all'>
  readonly group: FinanceQueueGroupKey
  readonly title: string
  readonly status: string
  readonly statusTone: FinanceQueueTone
  readonly amount?: string | undefined
  readonly amountLabel?: string | undefined
  readonly summary: string
  readonly meta: string
  /** 事项到期或计划付款日期（北京时间 YYYY-MM-DD）。 */
  readonly dueDate?: string | undefined
  readonly tags: readonly string[]
  readonly fields: readonly FinanceQueueField[]
  readonly steps: readonly FinanceQueueStep[]
  readonly evidence: readonly FinanceQueueEvidence[]
  readonly nextStep: string
  readonly assistantContext: string
  readonly assistantPrompts: readonly string[]
  readonly detailId?: FinanceDetailId | undefined
  readonly detailLabel?: string | undefined
  readonly tab?: FinanceTabId | undefined
  readonly payment?: FinancePaymentTarget | undefined
}

/** 顶部概览指标，点击可切换到对应业务域与风险类型的工作项。 */
export interface FinanceQueueKpi {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly detail: string
  readonly tone: 'hot' | 'neutral'
  readonly filter?: FinanceQueueFilter | undefined
  readonly focus?: FinanceWorkItem['kind'] | undefined
  readonly targetTab?: FinanceTabId | undefined
  readonly projectFilter?: FinanceProjectFilter | undefined
}

/** 按时间分组的队列段。 */
export interface FinanceQueueGroup {
  readonly key: FinanceQueueGroupKey
  readonly label: string
  readonly items: readonly FinanceWorkItem[]
}

/** 数据源受限或待补齐提示。 */
export interface FinanceQueueNotice {
  readonly key: string
  readonly label: string
  readonly state: FinanceState
}

/** 财务工作台队列的完整投影结果。 */
export interface FinanceQueue {
  readonly items: readonly FinanceWorkItem[]
  readonly groups: readonly FinanceQueueGroup[]
  readonly kpis: readonly FinanceQueueKpi[]
  readonly counts: Readonly<Record<FinanceQueueFilter, number>>
  readonly notices: readonly FinanceQueueNotice[]
}
