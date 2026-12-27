/** 财务工资批次模型：只包含批次安全字段与聚合参考，不依赖界面或网络。 */
import type { FinanceQueueField, FinanceQueueTone } from './finance-queue-model.ts'
import type { FinanceState } from './model.ts'

/** 工资批次页读取状态与列表投影。 */
export interface FinancePayrollBoard {
  readonly state: FinanceState
  readonly stateLabel: string
  readonly items: readonly FinancePayrollItem[]
  readonly note: string
}

/** 单个工资批次的脱敏展示条目。 */
export interface FinancePayrollItem {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly statusTone: FinanceQueueTone
  readonly amount?: string | undefined
  readonly amountLabel?: string | undefined
  readonly summary: string
  readonly meta: string
  readonly fields: readonly FinanceQueueField[]
  readonly assistantContext: string
  readonly assistantPrompts: readonly string[]
}
