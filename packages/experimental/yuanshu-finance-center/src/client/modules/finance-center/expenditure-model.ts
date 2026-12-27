/** 支出分析模型；区分付款事实与核算参考，不依赖界面或网络。 */
import type { FinanceRead } from './model.ts'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 工资参考数据不与付款单据相加。 */
export interface ExpenditureEvidence {
  readonly runs: FinanceRead<BusinessRecord>
  readonly payroll: FinanceRead<BusinessRecord>
}
/** 单项金额缺失时保留原因。 */
export interface ExpenditureValue { readonly amount: bigint | undefined; readonly note: string }
/** 本月支出只累计可核实的付款单据，其他来源单列。 */
export interface ExpenditureBoard {
  readonly title: string
  readonly paid: ExpenditureValue
  readonly pending: ExpenditureValue
  readonly total: bigint | undefined
  readonly categories: readonly { readonly name: string; readonly paid: bigint; readonly pending: bigint }[]
  readonly salary: ExpenditureValue
  readonly exceptions: readonly string[]
}
