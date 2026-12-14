/** 验证筛选范围内经营数字与制造关联数量来自接口事实。 */
import { expect, it } from 'vitest'
import type { CostOverview } from '../src/client/cost-model.ts'
import { costMixForOrders, selectCostOrders, summarizeCostOrders } from '../src/client/cost-viewmodel.ts'
import type { ManufacturingOverview } from '../src/client/manufacturing-model.ts'
import { manufacturingEvents, manufacturingOrders } from '../src/client/manufacturing-viewmodel.ts'

const order = (code: string, plant: string, status: string, margin: number) => ({
  order_no: code, plant, status, customer: '客户', product: '产品', quantity: 10,
  unit_price: 10, unit_cost: 6, revenue: 100, estimated_cost: 60,
  gross_profit: 40, gross_margin: margin, due_date: null,
  cost_items: { material: 4, labor: 2 }, cost_stages: { forming: 6 },
})

it('经营筛选后金额及成本结构只累计当前订单', () => {
  const data = { plants: [], orders: [order('A', 'XC', 'in_progress', 40),
    order('B', 'HF', 'completed', 40), order('C', 'HF', 'in_progress', 50)] } as unknown as CostOverview
  const selected = selectCostOrders(data, { plant: 'HF', phase: 'active' })
  expect(selected.map(item => item.order_no)).toEqual(['C'])
  expect(summarizeCostOrders(selected)).toMatchObject({ orderCount: 1, revenue: 100, estimatedCost: 60, grossProfit: 40 })
  expect(costMixForOrders(selected).map(item => item.value)).toEqual([40, 20])
  expect(selectCostOrders(data, { plant: null, phase: 'all', sortKey: 'order_no', sortDirection: 'desc' })
    .map(item => item.order_no)).toEqual(['C', 'B', 'A'])
})

it('制造订单由当前工单记录计算关联数量，事件级别过滤保留原值', () => {
  const data = { orders: [{ code: 'ORD-1', product: '产品', status: 'in_progress', quantity: 3, remark: '' }],
    work_orders: [{ order_code: 'ORD-1' }, { order_code: 'ORD-1' }],
    events: [{ code: 'EV-1', severity: 'warning', type: '预警', description: '异常', source: '工单' },
      { code: 'EV-2', severity: 'info', type: '通知', description: '正常', source: '系统' }] } as unknown as ManufacturingOverview
  expect(manufacturingOrders(data, 'code', 'asc', '')[0]?.work_order_count).toBe(2)
  expect(manufacturingEvents(data, 'code', 'asc', 'warning').map(item => item.code)).toEqual(['EV-1'])
})
