/** 采购管理纯计算：金额分布、风险关注、排序与分页；不访问网络，不依赖 React。 */
import type { OrderSort, ProcurementQuery, PurchaseOrder, SupplierExposure } from './model.ts'

/** 缺失或非法金额保持占位，不以零补齐；单位沿用采购台账。 */
export function procurementNumber(value: number | undefined, amount = false): string {
  return value === undefined ? '— — —' : new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: amount ? 2 : 0, maximumFractionDigits: amount ? 2 : 0,
  }).format(value)
}

/** 业务日期原样展示；带时区时间按北京时间转换，拒绝猜测无时区日期时间。 */
export function procurementDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/u.test(value)) return value
  if (!/(?:Z|[+-]\d{2}:\d{2})$/u.test(value) || !Number.isFinite(Date.parse(value))) return '— — —'
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value))
}

/** 交付风险采用后台 is_overdue；没有标识的记录不推断为正常。 */
export function orderRiskCounts(items: readonly PurchaseOrder[]) {
  return { overdue: items.every(row => row.overdue !== undefined) ? items.filter(row => row.overdue).length : undefined,
    undated: items.filter(row => !row.promisedDate).length }
}

/** 在完整检索结果上筛选与排序，再分页；未知值固定排末尾。 */
export function orderPage(items: readonly PurchaseOrder[], focus: ProcurementQuery['focus'], sort: OrderSort, page: number, size = 20) {
  const filtered = items.filter(row => focus === 'overdue' ? row.overdue === true : focus === 'undated' ? !row.promisedDate : true)
  const value = (row: PurchaseOrder): string | number | undefined => {
    switch (sort.key) {
      case 'amount': return row.amount
      case 'supplier': return row.supplier || undefined
      case 'orderDate': return row.orderDate || undefined
      case 'promisedDate': return row.promisedDate || undefined
      case 'delayDays': return row.delayDays
      default: return row.code || undefined
    }
  }
  const sorted = [...filtered].sort((a, b) => {
    const av = value(a), bv = value(b)
    if (av === undefined) return bv === undefined ? a.id.localeCompare(b.id) : 1
    if (bv === undefined) return -1
    const compared = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv), 'zh-CN', { numeric: true })
    return (sort.direction === 'asc' ? compared : -compared) || a.id.localeCompare(b.id)
  })
  const pages = Math.max(1, Math.ceil(filtered.length / size))
  const current = Math.max(1, Math.min(page, pages))
  return { items: sorted.slice((current - 1) * size, current * size), total: filtered.length, pages, page: current }
}

/** 金额有缺项时不计算供应商占比；按名称归集仅供管理参考，不等同供应商主键。 */
export function supplierExposure(items: readonly PurchaseOrder[]): readonly SupplierExposure[] | undefined {
  if (items.some(row => row.amount === undefined || !row.supplier)) return undefined
  const suppliers = new Map<string, { amount: number; count: number }>()
  let total = 0
  for (const row of items) {
    const cents = Math.round((row.amount ?? 0) * 100)
    if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(total + cents)) return undefined
    total += cents
    const previous = suppliers.get(row.supplier) ?? { amount: 0, count: 0 }
    suppliers.set(row.supplier, { amount: previous.amount + cents, count: previous.count + 1 })
  }
  return [...suppliers].map(([name, item]) => ({ name, amount: item.amount / 100, count: item.count,
    share: total > 0 ? item.amount / total : 0 })).sort((a, b) => b.amount - a.amount)
}
