/** 制造运营展示投影：纯函数处理订单、事件排序，不读取网络或 React。 */
import type { ManufacturingOverview } from './manufacturing-model.ts'

/** 概览订单排序字段。 */
export type ManufacturingOrderSortKey = 'code' | 'product' | 'status' | 'quantity' | 'work_order_count' | 'remark'

/** 概览事件排序字段。 */
export type ManufacturingEventSortKey = 'code' | 'type' | 'severity' | 'description' | 'source'

/** 对概览订单筛选及排序，关联工单数由同版本数据集计算。 */
export function manufacturingOrders(data: ManufacturingOverview, sortKey: ManufacturingOrderSortKey,
  direction: 'asc' | 'desc', status: string): readonly (ManufacturingOverview['orders'][number] & { readonly work_order_count: number })[] {
  const counts = new Map<string, number>()
  for (const work of data.work_orders) counts.set(work.order_code, (counts.get(work.order_code) ?? 0) + 1)
  const rows = data.orders.filter(order => status === '' || order.status === status)
    .map(order => ({ ...order, work_order_count: counts.get(order.code) ?? 0 }))
  return rows.sort((left, right) => compareValues(left[sortKey], right[sortKey], direction)
    || left.code.localeCompare(right.code, 'zh-CN', { numeric: true }))
}

/** 对协作事件筛选及排序，保持 API 原始事件内容。 */
export function manufacturingEvents(data: ManufacturingOverview, sortKey: ManufacturingEventSortKey,
  direction: 'asc' | 'desc', severity: string): readonly ManufacturingOverview['events'][number][] {
  return data.events.filter(event => severity === '' || event.severity === severity)
    .sort((left, right) => compareValues(left[sortKey], right[sortKey], direction)
      || left.code.localeCompare(right.code, 'zh-CN', { numeric: true }))
}

/** 对已声明状态显示中文，未知状态保留服务原值。 */
export function manufacturingStatus(status: string): string {
  const labels: Readonly<Record<string, string>> = {
    completed: '已完工', in_progress: '执行中', frozen: '冻结', queued: '排队',
    running: '运行中', idle: '空闲', broken: '故障', warning: '预警', info: '提示', danger: '严重',
  }
  return labels[status] ?? status
}

function compareValues(left: string | number | null, right: string | number | null,
  direction: 'asc' | 'desc'): number {
  const result = typeof left === 'number' && typeof right === 'number' ? left - right
    : String(left ?? '').localeCompare(String(right ?? ''), 'zh-CN', { numeric: true })
  return result * (direction === 'asc' ? 1 : -1)
}
