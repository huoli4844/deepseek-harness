/** 管理看板展示契约；只定义指标与待处理事项，不依赖网络或界面实现。 */
/** 明确范围和口径的管理指标。 */
export interface DecisionMetric {
  readonly label: string
  readonly value: string
  readonly hint: string
}
/** 由已核实事实产生的管理关注项，建议不自动执行。 */
export interface DecisionIssue {
  readonly key: string
  readonly title: string
  readonly fact: string
  readonly action: string
  readonly tone: 'warn' | 'neutral'
}
