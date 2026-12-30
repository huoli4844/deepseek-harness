/** 质量中心的读取状态和指标模型；只描述数据，不依赖 React、网络或展示文案。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 当前可用的全租户质量集合。 */
export const QUALITY_RESOURCES = ['inspections', 'ncm-orders', 'quality-exceptions', 'inspection-plans', 'arrivals'] as const
export type QualityResource = typeof QUALITY_RESOURCES[number]
export type QualityRecord = BusinessRecord
export type QualityPeriod = 'year' | 'six-months'
/** 质量中心四个一级页签标识。 */
export type QualityTabId = 'workbench' | 'inspections' | 'issues' | 'closure'
/** 质量工作台子视图：我的工作台、质量分析、业务流程。 */
export type QualityWorkbenchView = 'mine' | 'analysis' | 'flow'
/** 检验与任务子页签：检验记录、检验计划、检验任务。 */
export type QualityInspectionView = 'records' | 'plans' | 'tasks'
/** 不合格与异常子页签：不合格品单、质量异常。 */
export type QualityIssueView = 'ncm' | 'exceptions'
/** 闭环与追溯子页签：到货批次关联、CAPA 与放行。 */
export type QualityClosureView = 'arrivals' | 'capa'
export type QualityRead = { readonly state: 'ready'; readonly rows: readonly QualityRecord[] }
  | { readonly state: 'loading' | 'denied' | 'failure' }
/** 当前登录员工身份；个人工作台据此匹配负责人和检验人。 */
export type QualityIdentity = { readonly state: 'ready'; readonly userId: number }
  | { readonly state: 'loading' | 'denied' | 'failure' }
/** 质量展示使用的后台正式字段字典编码。 */
export type QualityDictionaryCode =
  | 'ss_inspection_type' | 'shaoshi_status_131' | 'shaoshi_status_76' | 'ss_incoming_inspection_conclusion'
  | 'ss_nonconformance_status' | 'ss_quality_severity' | 'qwh_ncm_disposition_method' | 'ss_ncm_defect_type'
  | 'ss_quality_exception_status' | 'ss_quality_exception_category' | 'shaoshi_inspection_status'
/** 按字段隔离的质量字典映射；加载失败时由静态中文兜底。 */
export type QualityDictionaries = Readonly<Record<QualityDictionaryCode, Readonly<Record<string, string>>>>
export type QualitySnapshot = Readonly<Record<QualityResource, QualityRead>> & {
  readonly identity: QualityIdentity
  readonly dictionaries?: QualityDictionaries | undefined
}
export type QualityState = 'loading' | 'ready' | 'denied' | 'failure' | 'missing' | 'unsupported' | 'empty'
export type MetricId = 'records' | 'inspected' | 'defective' | 'exceptions' | 'inspectedTrend' | 'defectiveTrend'
  | 'conclusions' | 'dispositions' | 'flow' | 'completion' | 'categories' | 'severity'
  | 'openExceptions' | 'dueExceptions' | 'overdueExceptions' | 'overdueNcm' | 'capa' | 'concession' | 'tasks'
/** 下钻记录明确来源，不把不同表的相同主键混为一条。 */
export interface QualityDetail {
  readonly resource: QualityResource
  readonly record: QualityRecord
}
/** 图表节点保留准确的组成记录，用于零值和分组明细核对。 */
export interface QualityPoint {
  readonly label: string
  readonly value: number
  readonly records: readonly QualityDetail[]
}
/** 指标中缺值与真实零值分离；数量/任务数/比例不得混用单位。 */
export interface QualityMetric {
  readonly id: MetricId
  readonly state: QualityState
  readonly value?: number
  readonly unit: 'records' | 'quantity' | 'percent'
  readonly points: readonly QualityPoint[]
  readonly records: readonly QualityDetail[]
  readonly excluded?: number
}
/** 已计算的质量面板，展示层只负责格式与交互。 */
export interface QualityBoard {
  readonly kpis: readonly QualityMetric[]
  readonly charts: readonly QualityMetric[]
  readonly risks: readonly QualityMetric[]
}
