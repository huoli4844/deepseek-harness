/** 项目预算与成本视图模型：项目列表、筛选与详情投影类型。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceQueueEvidence, FinanceQueueField, FinanceQueueTone } from './finance-queue-model.ts'

/** 项目筛选键。 */
export type FinanceProjectFilter = 'all' | 'over' | 'incomplete' | 'healthy'

/** 项目预算与成本对象投影。 */
export interface FinanceProjectViewItem {
  readonly id: string
  readonly filter: Exclude<FinanceProjectFilter, 'all'>
  readonly title: string
  readonly status: string
  readonly statusTone: FinanceQueueTone
  readonly amount?: string | undefined
  readonly amountLabel?: string | undefined
  readonly summary: string
  readonly meta: string
  readonly fields: readonly FinanceQueueField[]
  readonly evidence: readonly FinanceQueueEvidence[]
  readonly nextStep: string
  readonly assistantContext: string
  readonly assistantPrompts: readonly string[]
  /** 项目编码；缺失或不符合写接口要求时不能新增预算。 */
  readonly projectCode?: string | undefined
  /** 预算接口返回的原始预算行，用于逐项更新。 */
  readonly budgetEntries?: readonly BusinessRecord[] | undefined
}

/** 项目预算与成本页面投影结果。 */
export interface FinanceProjectsBoard {
  readonly items: readonly FinanceProjectViewItem[]
  readonly counts: Readonly<Record<FinanceProjectFilter, number>>
}
