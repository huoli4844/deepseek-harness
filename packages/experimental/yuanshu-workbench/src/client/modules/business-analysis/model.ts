/** 公司经营指标与项目组合快照的展示模型。 */
import type { CeoFinanceSnapshot } from '../header-metrics/model.ts'

/** 公司经营专题；只有正式公司级口径可填入数值。 */
export const COMPANY_TOPICS = [
  'revenue', 'margin', 'expenses', 'profit', 'receipts', 'cash', 'inventory', 'people',
] as const

/** 当前员工可访问项目的组合指标。 */
export const PORTFOLIO_METRICS = [
  'projects', 'active', 'completed', 'contracts', 'budget', 'cost', 'margin', 'marginRate', 'paid',
  'committed', 'forecast', 'invoiced', 'laborHours',
] as const

export type CompanyTopic = typeof COMPANY_TOPICS[number]
export type PortfolioMetric = typeof PORTFOLIO_METRICS[number]
export type PortfolioSnapshot = CeoFinanceSnapshot | undefined

/** 其他公司运营数据模块的授权查询结果。 */
export interface OperatingSnapshot {
  readonly salesMonths?: readonly { readonly month: string; readonly amount: number }[]
  readonly customerRecords?: number
  readonly missingContacts?: number
  readonly supplierRecords?: number
  readonly materialRecords?: number
  readonly pendingSuppliers?: number
  readonly workCenters?: number
  readonly taskRecords?: number
  readonly riskRecords?: number
  readonly userRecords?: number
  readonly inventoryRecords?: number
}

/** 各序列的月份使用业务发生日期，缺少日期或金额的记录单独计数。 */
export const HISTORY_KEYS = ['sales', 'costs', 'projects', 'hours', 'customers', 'suppliers'] as const
export type HistoryKey = typeof HISTORY_KEYS[number]
export interface MonthlyHistory { readonly months: Readonly<Record<string, number>>; readonly excluded: number }
export type History = Partial<Record<HistoryKey, MonthlyHistory>>
