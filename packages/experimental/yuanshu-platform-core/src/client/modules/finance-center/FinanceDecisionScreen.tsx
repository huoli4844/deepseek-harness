/** 财务管理概览；展示核实后的指标与关注项，不发起数据写入。 */
import type { FinanceDecisionBoard } from './decision-model.ts'
import { DecisionOverview } from '../../shared/management/DecisionOverview.tsx'

/** 付款行动清单已取消，单据状态在合同与单据页查看。 */
export function FinanceDecisionScreen({ board, section = 'all' }: {
  readonly board: FinanceDecisionBoard
  readonly section?: 'all' | 'overview' | 'documents'
}) {
  return section === 'documents' ? null : <DecisionOverview showMetricHints={false} metrics={board.metrics} issues={board.issues} />
}
