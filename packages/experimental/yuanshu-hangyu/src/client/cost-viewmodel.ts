/** 成本经营展示模型：从接口事实计算筛选投影，不依赖网络与 React。 */
import type { CostOverview, CostOrder } from './cost-model.ts'

const ITEM_NAMES: Readonly<Record<string, string>> = {
  material: '直接材料', consumable: '辅材与气体', energy: '能源动力', labor: '直接人工',
  equipment: '设备折旧', tooling: '模具摊销', quality: '质量成本', packaging: '包装',
  logistics: '物流交付', capital: '资金占用', overhead: '制造管理费',
}

/** 经营订单筛选条件。 */
export interface CostFilter {
  readonly plant: string | null
  readonly phase: 'active' | 'completed' | 'all'
  readonly sortKey?: CostSortKey
  readonly sortDirection?: 'asc' | 'desc'
}

/** 订单表允许排序的字段。 */
export type CostSortKey = 'order_no' | 'customer' | 'product' | 'plant' | 'quantity' | 'unit_price'
  | 'unit_cost' | 'gross_profit' | 'gross_margin' | 'due_date'

/** 当前订单范围内的测算合计。 */
export interface CostSummary {
  readonly orderCount: number
  readonly quantity: number
  readonly revenue: number
  readonly estimatedCost: number
  readonly grossProfit: number
  readonly grossMargin: number | null
}

/** 把金额格式化为人民币显示文本。 */
export function money(value: number): string {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format(value)
}

/** 只取在制订单，按毛利率从低到高展示。 */
export function activeOrders(data: CostOverview): readonly CostOrder[] {
  return selectCostOrders(data, { plant: null, phase: 'active' })
}

/** 按工厂和阶段筛选，毛利率低的订单排在前面。 */
export function selectCostOrders(data: CostOverview, filter: CostFilter): readonly CostOrder[] {
  const key = filter.sortKey ?? 'gross_margin'
  const direction = filter.sortDirection === 'desc' ? -1 : 1
  return data.orders.filter(order => (filter.plant === null || order.plant === filter.plant)
    && (filter.phase === 'all' || (order.status === 'completed') === (filter.phase === 'completed')))
    .sort((left, right) => {
      const lvalue = left[key] ?? ''
      const rvalue = right[key] ?? ''
      const compared = typeof lvalue === 'number' && typeof rvalue === 'number'
        ? lvalue - rvalue : String(lvalue).localeCompare(String(rvalue), 'zh-CN', { numeric: true })
      return direction * compared || left.order_no.localeCompare(right.order_no, 'zh-CN', { numeric: true })
    })
}

/** 对当前筛选订单求和，展示值均是测算而非财务过账。 */
export function summarizeCostOrders(orders: readonly CostOrder[]): CostSummary {
  const totals = orders.reduce((sum, order) => ({
    orderCount: sum.orderCount + 1,
    quantity: sum.quantity + order.quantity,
    revenue: sum.revenue + order.revenue,
    estimatedCost: sum.estimatedCost + order.estimated_cost,
    grossProfit: sum.grossProfit + order.gross_profit,
  }), { orderCount: 0, quantity: 0, revenue: 0, estimatedCost: 0, grossProfit: 0 })
  return { ...totals, grossMargin: totals.revenue > 0 ? totals.grossProfit / totals.revenue * 100 : null }
}

/** 计算在制订单的成本占比。 */
export function costMix(data: CostOverview): readonly { readonly name: string; readonly value: number; readonly share: number }[] {
  return costMixForOrders(activeOrders(data))
}

/** 按所选订单的单件成本与数量重算成本结构。 */
export function costMixForOrders(orders: readonly CostOrder[]): readonly {
  readonly name: string
  readonly value: number
  readonly share: number
}[] {
  const items = orders.reduce<Record<string, number>>((sum, order) => {
    for (const [code, unitCost] of Object.entries(order.cost_items)) sum[code] = (sum[code] ?? 0) + unitCost * order.quantity
    return sum
  }, {})
  const total = Object.values(items).reduce((sum, value) => sum + value, 0)
  return Object.entries(items).map(([code, value]) => ({
    name: ITEM_NAMES[code] ?? code, value, share: total ? value / total * 100 : 0,
  })).sort((left, right) => right.value - left.value)
}

/** 根据后端工厂目录显示名称，未知编号保留原值。 */
export function plantName(data: CostOverview, code: string): string {
  return data.plants.find(plant => plant.code === code)?.name ?? code
}

/** 将有时区的时间按北京时间展示，业务日期保持原样。 */
export function businessTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date)
}
