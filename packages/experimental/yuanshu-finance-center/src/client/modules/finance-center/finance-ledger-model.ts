/** 财务单据台账模型：合同、发票与付款申请的对象列表和详情投影类型。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinancePaymentTarget, FinanceQueueEvidence, FinanceQueueField, FinanceQueueTone } from './finance-queue-model.ts'

/** 单据台账类别筛选。 */
export type FinanceLedgerKind = 'contract' | 'invoice' | 'request'
/** 单据台账筛选键。 */
export type FinanceLedgerFilter = 'all' | FinanceLedgerKind

/** 台账中的一项财务单据对象。 */
export interface FinanceLedgerItem {
  readonly id: string
  readonly kind: FinanceLedgerKind
  readonly title: string
  readonly status: string
  readonly statusTone: FinanceQueueTone
  readonly amount?: string | undefined
  readonly amountLabel?: string | undefined
  readonly summary: string
  readonly meta: string
  readonly fields: readonly FinanceQueueField[]
  readonly evidence: readonly FinanceQueueEvidence[]
  readonly assistantContext: string
  readonly assistantPrompts: readonly string[]
  readonly payment?: FinancePaymentTarget | undefined
  /** 发票原始记录；用于预填发票更新表单，不直接展示。 */
  readonly invoice?: BusinessRecord | undefined
}

/** 单据台账投影结果。 */
export interface FinanceLedger {
  readonly items: readonly FinanceLedgerItem[]
  readonly counts: Readonly<Record<FinanceLedgerFilter, number>>
}
