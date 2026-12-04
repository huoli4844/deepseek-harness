/** 综合面板数据读取：经实时权限目录获取全租户列表及订单明细，不直连数据库。 */
import { completeBusinessRows as completeProcurementRows } from '../../shared/business-collection.ts'
import type { ReadResult } from './model.ts'
import type { ProcurementDashboardData, ProcurementRecord } from './dashboard-model.ts'
import { procurementObject, ProcurementReadError, queryProcurement, scopedProcurementRead } from './source.ts'

export { completeBusinessRows as completeProcurementRows } from '../../shared/business-collection.ts'

/** 封装读取降级，401/403保持明确受限状态。 */
export async function procurementResult<T>(work: () => Promise<T>): Promise<ReadResult<T>> {
  try { return { state: 'ready', data: await work() } } catch (error) {
    return { state: error instanceof ProcurementReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
  }
}

/** 四路并行读取订单详情；限定总调用数，拒绝发布部分明细统计。 */
async function orderDetails(rows: readonly ProcurementRecord[], signal: AbortSignal, read: typeof queryProcurement) {
  if (rows.length > 500) throw new Error('Procurement detail limit exceeded')
  const details: ProcurementRecord[] = []
  for (let i = 0; i < rows.length; i += 4) {
    signal.throwIfAborted()
    const batch = await Promise.all(rows.slice(i, i + 4).map(async (row) => {
      const raw = await read('purchase-orders/{id}', { id: String(row.id) }, signal)
      if (!procurementObject(raw) || String(raw.id) !== String(row.id) || !Array.isArray(raw.items)) {
        throw new Error('Invalid purchase order detail')
      }
      return raw
    }))
    details.push(...batch)
  }
  return details
}

/** 创建可测试的数据源；全局看板不接受订单搜索条件，不批量遍历供应商资质接口。 */
export function createDashboardSource(read = queryProcurement) {
  return async (signal: AbortSignal, publish: (data: ProcurementDashboardData) => void): Promise<void> => {
    const scopedRead = scopedProcurementRead(read)
    const failure = { state: 'failure' } as const
    const data: ProcurementDashboardData = { orders: failure, details: failure, requisitions: failure,
      comparisons: failure, arrivals: failure, suppliers: failure }
    const orders = procurementResult(() => completeProcurementRows('purchase-orders', signal, scopedRead))
    const results = await Promise.all([
      orders,
      procurementResult(() => completeProcurementRows('requisitions', signal, scopedRead)),
      procurementResult(() => completeProcurementRows('comparisons', signal, scopedRead)),
      procurementResult(() => completeProcurementRows('arrivals', signal, scopedRead)),
      procurementResult(() => completeProcurementRows('suppliers', signal, scopedRead)),
    ])
    const [order, requisitions, comparisons, arrivals, suppliers] = results
    const snapshot = { ...data, orders: order, requisitions, comparisons, arrivals, suppliers }
    if (signal.aborted) return
    // 详情依赖订单全集，等待后统一发布，避免旧请求覆盖新租户。
    const details = order.state === 'ready'
      ? await procurementResult(() => orderDetails(order.data, signal, scopedRead)) : order
    signal.throwIfAborted()
    publish({ ...snapshot, details })
  }
}
