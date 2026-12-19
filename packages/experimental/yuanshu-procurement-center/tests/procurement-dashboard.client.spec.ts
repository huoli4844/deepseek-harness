/** 全局采购指标口径：含税精确金额、唯一关联推进及部分到货排除，不读取网络。 */
import { expect, it } from 'vitest'
import type { ProcurementDashboardData, ProcurementRecord } from '../src/client/modules/procurement-center/dashboard-model.ts'
import { procurementDashboard, procurementMonths } from '../src/client/modules/procurement-center/dashboard-viewmodel.ts'
import { createDashboardSource } from '../src/client/modules/procurement-center/dashboard-source.ts'

const ready = (data: readonly ProcurementRecord[]) => ({ state: 'ready', data }) as const
const now = new Date('2026-12-04T06:00:00Z')
function data(): ProcurementDashboardData {
  const orders = [
    { id: 1, pr_id: 1, supplier_id: 3, supplier_name: '供应商', status: 'partial', total_amount: 1800, tax_amount: 234,
      order_date: '2026-11-08T09:00:00+08:00', promised_date: '2026-11-10', actual_delivery_date: '2026-11-10',
      items: [{ id: 1, material_id: 1, material_name: '物料', amount: 1800, tax_rate: 13 }] },
    { id: 2, pr_id: 1, supplier_id: 3, supplier_name: '供应商', status: 'approved', total_amount: 100, tax_amount: 13,
      order_date: '2026-12-03T01:00:00Z', promised_date: '2026-12-08', actual_delivery_date: '',
      items: [{ id: 2, material_id: 1, material_name: '物料', amount: 100, tax_rate: 13 }] },
    { id: 3, pr_id: 0, supplier_id: 4, supplier_name: '供应商', status: 'cancelled', total_amount: 300, tax_amount: 39,
      order_date: '2026-12-01', items: [] },
  ]
  return { orders: ready(orders), details: ready(orders), requisitions: ready([
    { id: 1, status: 'pending', urgency: 'high', created_at: '2026-11-01T10:00:00Z' },
    { id: 2, status: 'draft', urgency: 'normal', created_at: '2026-11-01T10:00:00Z' },
  ]), comparisons: ready([{ id: 1, pr_id: 1 }, { id: 2, pr_id: 1 }]),
  arrivals: ready([{ id: 1, po_id: 1 }, { id: 2, po_id: 1 }]), suppliers: ready([]) }
}

it('含税金额按北京时间归月，取消单排除，小额金额保留精度', () => {
  const model = procurementDashboard(data(), now)
  expect(procurementMonths(now)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
  expect(model.metrics.find(m => m.id === 'monthlyAmount')?.points?.map(p => p.value)).toEqual([0, 0, 0, 0, 2034, 113])
  expect(model.metrics.find(m => m.id === 'monthlyCount')?.points?.map(p => p.value)).toEqual([0, 0, 0, 0, 1, 1])
})

it('订单状态紧随采购金额排列，填充年度趋势右侧位置', () => {
  expect(procurementDashboard(data(), now).metrics.slice(0, 4).map(metric => metric.id))
    .toEqual(['monthlyAmount', 'orderStatus', 'monthlyCount', 'approval'])
})

it('推进以同一请购去重，拆单与多次到货不放大分母，不把非必经比价当连续漏斗', () => {
  const metric = procurementDashboard(data(), now).metrics.find(m => m.id === 'conversion')
  expect(metric?.points?.map(p => p.value)).toEqual([2, 1, 1, 1])
})

it('部分到货不参与完结准时率；无样本为未知，完结但缺日期单独排除', () => {
  const base = data()
  expect(procurementDashboard(base, now).metrics.find(m => m.id === 'delivery')).toMatchObject({ value: undefined, denominator: 0 })
  const changed = { ...base, details: ready([
    { id: 1, status: 'completed', promised_date: '2026-11-10', actual_delivery_date: '2026-11-09' },
    { id: 2, status: 'completed', promised_date: '2026-11-10', actual_delivery_date: '2026-11-12' },
    { id: 3, status: 'completed', promised_date: '', actual_delivery_date: '' },
  ]) }
  expect(procurementDashboard(changed, now).metrics.find(m => m.id === 'delivery'))
    .toMatchObject({ value: 50, denominator: 2, excluded: 1 })
})

it('供应商按ID而非同名归集，物料税额不平时不发布排行', () => {
  const base = data(), records = base.details?.state === 'ready' ? base.details.data : []
  const changed = { ...base, details: ready([...records, { ...records[1], id: 4, supplier_id: 8 }]) }
  expect(procurementDashboard(changed, now).metrics.find(m => m.id === 'supplierTop')?.points).toHaveLength(2)
  const bad = { ...base, details: ready([{ ...records[0], tax_amount: 200 }]) }
  expect(procurementDashboard(bad, now).metrics.find(m => m.id === 'materialTop')?.state).toBe('incomplete')
})

it('风险草稿与审批分离，资质不冒报零，权限失败独立降级', () => {
  const base = data(), model = procurementDashboard(base, now)
  expect(model.risks.find(m => m.id === 'approvalAging')?.value).toBe(1)
  expect(model.risks.find(m => m.id === 'draftAging')?.value).toBe(1)
  expect(model.risks.find(m => m.id === 'expiring')).toMatchObject({ state: 'unsupported' })
  expect(procurementDashboard({ ...base, details: { state: 'denied' } }, now).metrics.find(m => m.id === 'monthlyAmount')?.state).toBe('denied')
})

it('全局源完整读取后按ID取详情，不传入列表搜索条件，保留每个区域失败', async () => {
  const requests: string[] = []
  const read = async (resource: string, params: Readonly<Record<string, string>>) => {
    requests.push(resource)
    expect(params).not.toHaveProperty('keyword')
    if (resource === 'purchase-orders/{id}') return { id: 1, items: [], tax_amount: 0 }
    return { total: resource === 'purchase-orders' ? 1 : 0, items: resource === 'purchase-orders' ? [{ id: 1 }] : [] }
  }
  let result: ProcurementDashboardData | undefined
  await createDashboardSource(read)(new AbortController().signal, (value) => { result = value })
  expect(requests).toContain('purchase-orders/{id}')
  expect(requests).toContain('quotations')
  expect(result?.details?.state).toBe('ready')
  expect(result?.quotations?.state).toBe('ready')
})

it('采购 KPI 采用订单头未税金额与待审批/待转订单口径，含税趋势口径保持不变', () => {
  const model = procurementDashboard(data(), now, 'year')
  const net = model.kpis.find(metric => metric.id === 'netAmount')
  expect(net).toMatchObject({ state: 'ready', value: 1900, amount: true })
  expect(net?.rows.map(row => row.id)).toEqual([1, 2])
  const gross = model.metrics.find(metric => metric.id === 'monthlyAmount')?.points?.reduce((total, point) => total + point.value, 0)
  expect(gross).toBe(2147)
  expect(model.kpis.find(metric => metric.id === 'delivery')).toMatchObject({ state: 'ready', value: undefined, denominator: 0 })
  expect(model.kpis.find(metric => metric.id === 'pendingSupplier')).toMatchObject({ state: 'ready', value: 0 })
})

it('采购 KPI 把已批准请购计入待转订单，排除草稿；缺少未税金额时不发布部分合计', () => {
  const base = data()
  const requisitions = {
    ...base,
    requisitions: ready([
      { id: 1, status: 'pending', urgency: 'high', created_at: '2026-11-01T10:00:00Z' },
      { id: 2, status: 'draft', urgency: 'normal', created_at: '2026-11-01T10:00:00Z' },
      { id: 3, status: 'approved', urgency: 'normal', created_at: '2026-11-02T10:00:00Z' },
    ]),
  }
  expect(procurementDashboard(requisitions, now, 'year').kpis.find(metric => metric.id === 'toBeConverted'))
    .toMatchObject({ state: 'ready', value: 2 })
  const missingNet = { ...base, details: ready([{ id: 1, status: 'confirmed', order_date: '2026-11-08', tax_amount: 13 }]) }
  const net = procurementDashboard(missingNet, now, 'year').kpis.find(metric => metric.id === 'netAmount')
  expect(net?.state).toBe('incomplete')
  expect(net?.value).toBeUndefined()
})

it('本年度从北京年初统计至本月，近六个月跨年且两种视角保持独立', () => {
  const early = new Date('2027-01-01T00:30:00+08:00')
  expect(procurementMonths(early, 'year')).toEqual(['2027-01'])
  expect(procurementMonths(early, 'six-months')).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'])
  const annual = procurementDashboard(data(), now, 'year').metrics.find(metric => metric.id === 'monthlyAmount')
  expect(annual?.points).toHaveLength(12)
  expect(annual?.points?.[0]?.label).toBe('2026-01')
  expect(annual?.points?.[11]?.value).toBe(113)
})
