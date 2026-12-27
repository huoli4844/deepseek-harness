/** 财务中心只读数据模型：项目预算成本与财务单据保持独立口径。 */
import type { ExpenditureEvidence } from './expenditure-model.ts'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { loadBudgetPortfolio } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

export type FinanceProject = Awaited<ReturnType<typeof loadBudgetPortfolio>>[number]
export type FinanceRead<T> = { readonly state: 'ready'; readonly rows: readonly T[] }
  | { readonly state: 'loading' | 'denied' | 'failure' }
export interface FinanceSnapshot {
  readonly expenditure?: ExpenditureEvidence
  readonly projects: FinanceRead<FinanceProject>
  readonly contracts: FinanceRead<BusinessRecord>
  readonly invoices: FinanceRead<BusinessRecord>
  readonly requests: FinanceRead<BusinessRecord>
}
export type FinanceState = 'loading' | 'ready' | 'denied' | 'failure' | 'missing' | 'unsupported'
export interface FinanceMetric {
  readonly id: 'contractAmount' | 'budget' | 'cost' | 'contracts' | 'invoices' | 'requests' | 'revenue' | 'cash' | 'profit'
  readonly state: FinanceState
  readonly value?: bigint | number
  readonly unit: 'yuan' | 'records'
}
export interface FinanceSeries {
  readonly id: 'invoiceTrend' | 'projectComparison' | 'contractTrend' | 'paymentTrend'
  readonly state: FinanceState
  readonly labels: readonly string[]
  readonly series: readonly { readonly name: string; readonly values: readonly number[] }[]
}
export interface FinanceBoard {
  readonly projectReadState: FinanceState
  readonly metrics: readonly FinanceMetric[]
  readonly charts: readonly FinanceSeries[]
  readonly projects: readonly FinanceProject[]
  readonly contracts: readonly BusinessRecord[]
  readonly invoices: readonly BusinessRecord[]
  readonly requests: readonly BusinessRecord[]
  readonly contractStatuses: readonly FinanceBucket[]
  readonly contractTypes: readonly FinanceBucket[]
  readonly requestStatuses: readonly FinanceBucket[]
  readonly invoiceStatuses: readonly FinanceBucket[]
  readonly requestTypes: readonly FinanceBucket[]
  readonly attention: readonly FinanceAttention[]
}
/** 分组明确保留原始枚举值，展示层只翻译已核实的编码。 */
export interface FinanceBucket { readonly key: string; readonly count: number; readonly amount?: number }
export interface FinanceAttention {
  readonly id: 'pendingRequests' | 'overBudget'
  readonly state: FinanceState
  readonly value?: number | bigint
  readonly unit: 'records' | 'yuan'
}
/** 可下钻的财务图表与分组标识。 */
export type FinanceDetailId = FinanceMetric['id'] | FinanceSeries['id']
  | 'contractStatuses' | 'contractTypes' | 'requestStatuses' | 'requestTypes' | 'invoiceStatuses'
