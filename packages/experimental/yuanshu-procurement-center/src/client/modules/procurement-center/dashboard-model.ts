/** 采购综合面板模型：完整查询分区和统计输出，不依赖 React、请求或样式。 */
import type { ReadResult } from './model.ts'

/** 后台正式返回的业务记录，具体字段在计算层按已核实契约读取。 */
export type ProcurementRecord = Readonly<Record<string, unknown>>

/** 供应商档案字段对应的后台字典编码。 */
export type ProcurementDictionaryCode = 'ss_supplier_type' | 'shaoshi_admission_status'

/** 按字典编码和后台存储值索引的中文标签。 */
export type ProcurementDictionaries = Readonly<Record<ProcurementDictionaryCode, Readonly<Record<string, string>>>>

/** 各分区独立授权和失败，明细不完整时不替代订单全集。 */
export interface ProcurementDashboardData {
  readonly orders?: ReadResult<readonly ProcurementRecord[]>
  readonly details?: ReadResult<readonly ProcurementRecord[]>
  readonly requisitions?: ReadResult<readonly ProcurementRecord[]>
  readonly comparisons?: ReadResult<readonly ProcurementRecord[]>
  readonly quotations?: ReadResult<readonly ProcurementRecord[]>
  readonly arrivals?: ReadResult<readonly ProcurementRecord[]>
  readonly suppliers?: ReadResult<readonly ProcurementRecord[]>
  readonly dictionaries?: ProcurementDictionaries | undefined
}

/** 面板统计项，原始值参与排序和图形比例；行明细可下钻。 */
export interface DashboardPoint {
  readonly label: string
  readonly value: number
  readonly rows: readonly ProcurementRecord[]
}

/** 一个完整口径指标；未知值不使用零代替。 */
export interface DashboardMetric {
  readonly id: string
  readonly amount?: boolean
  readonly percent?: boolean
  readonly points: readonly DashboardPoint[] | undefined
  readonly rows: readonly ProcurementRecord[]
  readonly value?: number | undefined
  readonly denominator?: number | undefined
  readonly excluded?: number | undefined
  readonly state: 'ready' | 'loading' | 'denied' | 'failure' | 'incomplete' | 'unsupported'
}

/** 近六个月趋势共用月份坐标；kpis 为顶部结论指标，与图表面板共用同一全量口径。 */
export interface DashboardModel {
  readonly kpis: readonly DashboardMetric[]
  readonly metrics: readonly DashboardMetric[]
  readonly risks: readonly DashboardMetric[]
}

/** 趋势期间：本年度截至本月，或包含本月的最近六个自然月。 */
export type ProcurementPeriod = 'year' | 'six-months'
