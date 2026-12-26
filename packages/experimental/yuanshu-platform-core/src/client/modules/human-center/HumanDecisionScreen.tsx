/** 人力管理决策展示；指标、异常和投入证据分层，不自行推断经营数据。 */
import type { HumanDecisionBoard } from './decision-model.ts'
import { DecisionOverview } from '../../shared/management/DecisionOverview.tsx'
import css from './human-center.module.css'
import { humanDecisionCharts } from './decision-charts.ts'
import { HumanDecisionCharts } from './HumanDecisionCharts.tsx'
import { HrPeopleInvestmentPanel } from './HrPeopleInvestmentPanel.tsx'

/** 按人员投入与负荷、项目成本和岗位结构组织内容，不显示工资核算明细。 */
export function HumanDecisionScreen({ board, section = 'all' }: { readonly board: HumanDecisionBoard; readonly section?: 'all' | 'overview' | 'projects' | 'people' }) {
  const charts = humanDecisionCharts(board)
  return <>{(section === 'all' || section === 'overview') && <DecisionOverview showMetricHints={false} metrics={board.metrics} issues={board.issues} />}
    {(section === 'all' || section === 'projects') && <>
      <HrPeopleInvestmentPanel board={board} />
      <HumanDecisionCharts title="项目人员投入核对" charts={charts[0] ?? []} />
      <p className={css.explanation}>项目账号与员工档案分开核对，避免按同名或编号误关联。没有工时记录不能直接认定闲置；应填工时、请假和职能工作规则尚未齐备。</p>
      <HumanDecisionCharts title="项目人力投入与计价成本" charts={charts[1] ?? []} /></>}
    {(section === 'all' || section === 'people') && <HumanDecisionCharts title="关键岗位人员核对" charts={charts[2] ?? []} />}
  </>
}
