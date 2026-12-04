/** 供应商图表数据层：复用已加载的目录结果并校验档案，不发起重复请求。 */
import { parseSupplierPage } from '../business-modules/supplier-api.ts'
import type { SupplierRecord } from '../business-modules/supplier-model.ts'
import type { ProcurementDashboardData } from './dashboard-model.ts'

/** 经全量档案解析后的读取结果，解析不完整不得发布部分统计。 */
export type SupplierInsightsRead = { readonly state: 'ready'; readonly data: readonly SupplierRecord[] }
  | { readonly state: 'denied' | 'failure' | 'incomplete' }

/** 验证采购综合面板已读取的每家供应商都可参与图表统计。 */
export function supplierInsightRecords(read: ProcurementDashboardData['suppliers'] | undefined): SupplierInsightsRead | undefined {
  if (read?.state !== 'ready') return read
  try {
    const records = parseSupplierPage({ data: { items: read.data, total: read.data.length } }, 1, read.data.length).items
    return records.length === read.data.length ? { state: 'ready', data: records } : { state: 'incomplete' }
  } catch { return { state: 'incomplete' } }
}
