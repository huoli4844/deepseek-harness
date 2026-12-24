/** 人力单据资源概览模型：按资源聚合的指标与状态分布。 */

/** 单个概览指标；值为空时保留 null，由展示层显示占位符而非零。 */
export interface HrResourceOverviewMetric {
  readonly key: string
  readonly value: number | null
}

/** 状态分布项：状态原值与记录数。 */
export interface HrResourceOverviewStage {
  readonly status: string
  readonly count: number
}

/** 单个资源的概览数据；只包含后台返回的指标与状态分布。 */
export interface HrResourceOverview {
  readonly metrics: readonly HrResourceOverviewMetric[]
  readonly stages: readonly HrResourceOverviewStage[]
}
