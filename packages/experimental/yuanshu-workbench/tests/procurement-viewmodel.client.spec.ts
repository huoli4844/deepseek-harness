/** 采购中心纯计算测试：未知不冒充正常，先排序再分页，金额归集不依赖浏览器。 */
import { expect, it } from 'vitest'
import type { PurchaseOrder } from '../src/client/modules/procurement-center/model.ts'
import { orderPage, orderRiskCounts, procurementDate, procurementNumber, supplierExposure } from '../src/client/modules/procurement-center/viewmodel.ts'

const row = (id: number, patch: Partial<PurchaseOrder> = {}): PurchaseOrder => ({
  id: String(id), code: `PO-${id}`, supplier: '甲供应商', amount: id, orderDate: '2026-12-01',
  promisedDate: '', overdue: false, delayDays: 0, ...patch,
})

it('排序覆盖完整集合再截取页，未知金额始终排在后面，筛选能跨原始页', () => {
  const items = Array.from({ length: 41 }, (_, i) => row(i + 1, { overdue: i === 40 }))
  const result = orderPage(items, 'all', { key: 'amount', direction: 'desc' }, 1)
  expect(result.items[0]?.id).toBe('41')
  expect(result.total).toBe(41)
  expect(result.pages).toBe(3)
  expect(orderPage(items, 'overdue', { key: 'amount', direction: 'asc' }, 9).items[0]?.id).toBe('41')
  expect(orderPage([row(1, { amount: undefined }), row(2)], 'all', { key: 'amount', direction: 'desc' }, 1).items[1]?.id).toBe('1')
})

it('风险只采用后台布尔值，缺失不补零，未填写交期独立统计', () => {
  expect(orderRiskCounts([row(1, { overdue: undefined })])).toEqual({ overdue: undefined, undated: 1 })
  expect(orderRiskCounts([row(1, { overdue: true }), row(2)])).toEqual({ overdue: 1, undated: 2 })
  expect(orderPage([row(1), row(2, { promisedDate: '2026-12-08' })], 'undated', { key: 'code', direction: 'asc' }, 1).total).toBe(1)
})

it('供应商分布包含完整金额，避免浮点累加；缺金额或供应商时停止计算占比', () => {
  const distribution = supplierExposure([row(1, { amount: 0.1 }), row(2, { amount: 0.2 }), row(3, { supplier: '乙供应商', amount: 0.3 })])
  expect(distribution?.[0]).toMatchObject({ amount: 0.3, share: 0.5 })
  expect(supplierExposure([row(1, { amount: undefined })])).toBeUndefined()
  expect(supplierExposure([row(1, { supplier: '' })])).toBeUndefined()
  expect(supplierExposure([row(1, { amount: 0 })])?.[0]?.share).toBe(0)
})

it('时间戳按北京时间展示，业务日期不偏移，未知数据保持占位', () => {
  expect(procurementDate('2026-12-01T20:00:00Z')).toBe('2026-12-02')
  expect(procurementDate('2026-12-01')).toBe('2026-12-01')
  expect(procurementDate('2026-12-01T20:00:00')).toBe('— — —')
  expect(procurementNumber(undefined)).toBe('— — —')
  expect(procurementNumber(0, true)).toBe('0.00')
})
