/** 财务决策展示模型；区分预算控制、付款申请与正式财务口径，不依赖网络或 React。 */
import type { DecisionIssue, DecisionMetric } from '../../shared/management/model.ts'
import type { ArchiveRow } from '../../shared/ArchiveTable.tsx'
/** 财务负责人和老板需要的事实、处理建议与核对明细。 */
export interface FinanceDecisionBoard {
  readonly month: string
  readonly scope: string
  readonly metrics: readonly DecisionMetric[]
  readonly issues: readonly DecisionIssue[]
  readonly projects: readonly ArchiveRow[]
  readonly payments: readonly ArchiveRow[]
  readonly report: string
}
