/** 财务分析展示模型：指标档位、图表、分布与关注项，不依赖 React 或网络。 */
import type { FinanceDetailId, FinanceSeries, FinanceState } from './model.ts'

/** 财务分析数据可用性等级：A=有可展示数据来源，C=后台暂未提供；等级仅用于模型判断，不在界面展示。 */
export type FinanceAnalysisGrade = 'A' | 'B' | 'C'

/** 财务分析关注项的下钻目标：跳转到对应待办筛选或项目预算成本筛选。 */
export type FinanceAnalysisDrill = 'pending-payments' | 'over-budget' | 'incomplete-projects'

/** 财务分析顶部指标卡。 */
export interface FinanceAnalysisMetric {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly unit?: string | undefined
  readonly grade: FinanceAnalysisGrade
  readonly state: FinanceState
  readonly stateLabel: string
  readonly sourceLabel: string
  readonly detailId?: FinanceDetailId | undefined
  readonly hint?: string | undefined
}

/** 财务分析趋势或预算成本对比图。 */
export interface FinanceAnalysisChart {
  readonly id: FinanceSeries['id']
  readonly title: string
  readonly hint: string
  readonly state: FinanceState
  readonly stateLabel: string
  readonly sourceLabel: string
  readonly kind: 'combo' | 'bar'
  readonly unit: string
  readonly labels: readonly string[]
  readonly series: readonly { readonly name: string; readonly values: readonly number[] }[]
  readonly detailId: FinanceDetailId
}

/** 财务分析状态或类型分布图。 */
export interface FinanceAnalysisDistribution {
  readonly id: FinanceDetailId
  readonly title: string
  readonly hint: string
  readonly state: FinanceState
  readonly stateLabel: string
  readonly sourceLabel: string
  readonly unit: string
  readonly groups: readonly { readonly key: string; readonly label: string; readonly count: number }[]
}

/** 财务分析关注项与暂未提供的统计项。 */
export interface FinanceAnalysisAttention {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly grade: FinanceAnalysisGrade
  readonly state: FinanceState
  readonly stateLabel: string
  readonly sourceLabel: string
  readonly hint: string
  readonly drill?: FinanceAnalysisDrill | undefined
}

/** 财务分析页完整投影。 */
export interface FinanceAnalysisBoard {
  readonly metrics: readonly FinanceAnalysisMetric[]
  readonly charts: readonly FinanceAnalysisChart[]
  readonly distributions: readonly FinanceAnalysisDistribution[]
  readonly attention: readonly FinanceAnalysisAttention[]
  readonly note: string
}
