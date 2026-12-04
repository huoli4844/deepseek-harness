/** 采购中心数据层：仅访问宿主已授权的只读目录代理，不直连云端或数据库。 */
import { BusinessReadError as ProcurementReadError, queryBusinessResource as queryProcurement, scopedBusinessRead as scopedProcurementRead } from '../../shared/business-read.ts'
export { BusinessReadError as ProcurementReadError, queryBusinessResource as queryProcurement, scopedBusinessRead as scopedProcurementRead } from '../../shared/business-read.ts'
import type { LedgerSummary, OrderCollection, PurchaseOrder, ReadResult } from './model.ts'

/** 缩窄接口对象，拒绝数组和空值。 */
export function procurementObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 有效非负十进制数，空值不等同零。 */
export function procurementDecimal(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return undefined
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

/** 校验完整列表总数。 */
export function procurementCount(value: unknown): number | undefined {
  const n = procurementDecimal(value)
  return n !== undefined && Number.isSafeInteger(n) ? n : undefined
}

function text(value: unknown): string { return typeof value === 'string' ? value : '' }

/** 校验台账已声明的汇总；返回明细与总数矛盾时不展示对应计数。 */
export function parseLedger(raw: unknown): LedgerSummary {
  if (!procurementObject(raw) || !procurementObject(raw.summary)) throw new Error('Invalid procurement ledger')
  const s = raw.summary
  const pr = procurementCount(s.pr_count), po = procurementCount(s.po_count), pending = procurementCount(s.pr_pending_count)
  const badPr = pr !== undefined && Array.isArray(raw.requisitions) && raw.requisitions.length > pr
  const badPo = po !== undefined && Array.isArray(raw.purchase_orders) && raw.purchase_orders.length > po
  const badPending = pr !== undefined && pending !== undefined && pending > pr
  return {
    orderCount: badPo ? undefined : po, orderAmount: badPo ? undefined : procurementDecimal(s.po_total),
    pendingRequests: badPr || badPending ? undefined : pending,
    receivedAmount: procurementDecimal(s.received_total), paidAmount: procurementDecimal(s.paid_total),
    pendingPayment: procurementDecimal(s.pending_payment),
    inconsistent: badPr || badPo || badPending,
  }
}

/** 解析云端订单；保留零金额与未知交付状态的区别。 */
export function parseOrder(raw: unknown): PurchaseOrder {
  if (!procurementObject(raw) || (typeof raw.id !== 'number' && typeof raw.id !== 'string') || !String(raw.id)) {
    throw new Error('Invalid purchase order')
  }
  return { id: String(raw.id), code: text(raw.code), supplier: text(raw.supplier_name), amount: procurementDecimal(raw.total_amount),
    orderDate: text(raw.order_date), promisedDate: text(raw.promised_date),
    overdue: typeof raw.is_overdue === 'boolean' ? raw.is_overdue : undefined, delayDays: procurementCount(raw.delay_days) }
}

/** 注入读取函数，以便离线验证拒绝、截断和多页数据，不依赖 React。 */
export function createProcurementSource(read = queryProcurement) {
  async function result<T>(work: () => Promise<T>): Promise<ReadResult<T>> {
    try { return { state: 'ready', data: await work() } } catch (error) {
      return { state: error instanceof ProcurementReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
    }
  }
  return {
    ledger: (signal: AbortSignal) => result(async () => parseLedger(await read('procurement-ledger',
      { pr_page_size: '1', po_page_size: '1' }, signal))),
    orders: (keyword: string, signal: AbortSignal) => result<OrderCollection>(async () => {
      const scopedRead = scopedProcurementRead(read)
      const items = new Map<string, PurchaseOrder>()
      let expected: number | undefined
      // 只读代理最多返回五十条；完整拉取后才能做风险和供应商统计。
      for (let page = 1; page <= 200; page++) {
        signal.throwIfAborted()
        const raw = await scopedRead('purchase-orders', { keyword, page: String(page), page_size: '50' }, signal)
        if (!procurementObject(raw) || !Array.isArray(raw.items)) throw new Error('Invalid order collection')
        const total = procurementCount(raw.total)
        if (total === undefined || (expected !== undefined && expected !== total)) throw new Error('Order total changed')
        expected = total
        const before = items.size
        for (const row of raw.items) { const item = parseOrder(row); items.set(item.id, item) }
        if (items.size === total) return { items: [...items.values()], total }
        if (items.size > total || items.size === before || raw.items.length === 0) throw new Error('Incomplete orders')
      }
      throw new Error('Order collection too large')
    }),
  }
}
