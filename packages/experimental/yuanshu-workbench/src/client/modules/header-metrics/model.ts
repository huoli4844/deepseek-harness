/** 顶栏岗位指标的展示契约；只定义值与比较状态，不依赖界面和取数实现。 */
import type { WorkbenchKey } from '../../core/locales/locales.ts'

/** 单个岗位指标；缺少实时投影时 value 为空。 */
export interface HeaderMetric {
  readonly labelKey?: WorkbenchKey
  readonly label?: string
  readonly groupKey?: WorkbenchKey
  readonly group?: string
  readonly value: string | undefined
  readonly change: { readonly direction: 'up' | 'down' | 'flat'; readonly points: string } | undefined
  readonly statusKey: 'header.metric.demo' | 'header.metric.pending' | 'header.metric.source'
    | 'header.finance.projectSource' | 'header.finance.projectListSource'
    | 'header.finance.pending' | 'header.finance.cashPending' | undefined
}

/** 宿主岗位简报返回的实际指标。 */
export interface BriefingMetric {
  readonly label: string
  readonly value: number
  readonly position?: string
}

/** 宿主按已授权项目财务汇总计算的真实快照。 */
export interface CeoFinanceSnapshot {
  readonly projectCount: number
  readonly activeProjects?: number
  readonly completedProjects?: number
  readonly budgetTotal?: number
  readonly contractAmount?: number
  readonly actualCost?: number
  readonly grossMargin?: number
  readonly paidTotal?: number
  readonly grossMarginRate?: number
  readonly committedTotal?: number
  readonly forecastTotal?: number
  readonly invoicedTotal?: number
  readonly laborHours?: number
}

/** 顶栏读取结果；岗位简报和项目财务分别允许降级。 */
export interface HeaderMetricsData {
  readonly kpis?: readonly BriefingMetric[]
  readonly finance?: CeoFinanceSnapshot
}
