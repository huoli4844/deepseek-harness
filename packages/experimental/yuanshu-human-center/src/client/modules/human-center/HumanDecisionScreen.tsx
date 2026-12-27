/** 人力管理决策展示；指标、异常和投入证据分层，不自行推断经营数据。 */
import type { HumanDecisionBoard } from './decision-model.ts'
import { DecisionOverview } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrPeopleInvestmentPanel } from './HrPeopleInvestmentPanel.tsx'

/** 按人员投入与负荷、项目成本组织内容，不显示工资核算明细。 */
export function HumanDecisionScreen({ board, section = 'all' }: { readonly board: HumanDecisionBoard; readonly section?: 'all' | 'overview' | 'projects' }) {
  return <>{(section === 'all' || section === 'overview') && <DecisionOverview showMetricHints={false} metrics={board.metrics} issues={board.issues} />}
    {(section === 'all' || section === 'projects') && <HrPeopleInvestmentPanel board={board} />}
  </>
}
