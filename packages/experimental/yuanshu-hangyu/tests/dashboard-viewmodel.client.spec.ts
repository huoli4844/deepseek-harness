/** 验证筛选范围内经营数字与制造关联数量来自接口事实。 */
import { expect, it } from 'vitest'
import type { CostOverview } from '../src/client/cost-model.ts'
import { costMixForOrders, selectCostOrders, summarizeCostOrders } from '../src/client/cost-viewmodel.ts'
import type { ManufacturingOverview } from '../src/client/manufacturing-model.ts'
import { manufacturingEvents, manufacturingOrders } from '../src/client/manufacturing-viewmodel.ts'

const order = (code: string, plant: string, status: string, margin: number): CostOverview['orders'][number] => ({
  order_no: code, plant, status, customer: '客户', product: '产品', quantity: 10,
  unit_price: 10, unit_cost: 6, revenue: 100, estimated_cost: 60,
  gross_profit: 40, gross_margin: margin, due_date: null,
  cost_items: { material: 4, labor: 2 }, cost_stages: { forming: 6 },
})

it('经营筛选后金额及成本结构只累计当前订单', () => {
  const data: CostOverview = {
    dataset_code: 'hangyu-cost', dataset_version: 1, data_kind: 'simulation', as_of_at: '2026-12-02',
    driver_set: 'test', currency: 'CNY', plants: [], orders: [order('A', 'XC', 'in_progress', 40),
      order('B', 'HF', 'completed', 40), order('C', 'HF', 'in_progress', 50)],
    totals: { quantity: 30, revenue: 300, estimated_cost: 180, gross_profit: 120 }, active_cost_items: {},
  }
  const selected = selectCostOrders(data, { plant: 'HF', phase: 'active' })
  expect(selected.map(item => item.order_no)).toEqual(['C'])
  expect(summarizeCostOrders(selected)).toMatchObject({ orderCount: 1, revenue: 100, estimatedCost: 60, grossProfit: 40 })
  expect(costMixForOrders(selected).map(item => item.value)).toEqual([40, 20])
  expect(selectCostOrders(data, { plant: null, phase: 'all', sortKey: 'order_no', sortDirection: 'desc' })
    .map(item => item.order_no)).toEqual(['C', 'B', 'A'])
})

it('制造订单由当前工单记录计算关联数量，事件级别过滤保留原值', () => {
  const data: ManufacturingOverview = {
    dataset_code: 'hangyu-manufacturing', dataset_version: 1, data_kind: 'simulation', as_of_at: '2026-12-02',
    counts: { orders: 1, work_orders: 2, operations: 0, equipment: 0, rules: 0, knowledge: 0,
      events: 2, order_quantity: 3, work_order_quantity: 3 },
    work_order_status: {}, equipment_status: {},
    orders: [{ code: 'ORD-1', product: '产品', status: 'in_progress', quantity: 3, remark: '' }],
    work_orders: [
      { code: 'WO-1', order_code: 'ORD-1', status: 'queued', quantity: 1, workshop: '装配', priority: 'P1' },
      { code: 'WO-2', order_code: 'ORD-1', status: 'queued', quantity: 2, workshop: '装配', priority: 'P1' },
    ],
    equipment: [], rules: [], knowledge: [],
    events: [
      { code: 'EV-1', severity: 'warning', type: '预警', title: '异常', description: '异常', source: '工单' },
      { code: 'EV-2', severity: 'info', type: '通知', title: '正常', description: '正常', source: '系统' },
    ],
  }
  expect(manufacturingOrders(data, 'code', 'asc', '')[0]?.work_order_count).toBe(2)
  expect(manufacturingEvents(data, 'code', 'asc', 'warning').map(item => item.code)).toEqual(['EV-1'])
})
