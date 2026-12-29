/** 物资统计验证单位隔离、真实空集合、跨仓库存量、安全阈值、北京日期与未知口径，不依赖网络。 */
import { expect, it } from 'vitest'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialRead, MaterialSnapshot } from '../src/client/modules/material-center/model.ts'
import { materialBoard } from '../src/client/modules/material-center/viewmodel.ts'
import { materialDate, materialMonths } from '../src/client/modules/material-center/selectors.ts'
import { materialDetailRows, materialPointLabel } from '../src/client/modules/material-center/presentation.ts'
import { materialPageNumbers, materialRiskTarget } from '../src/client/modules/material-center/material-ledger.ts'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
const now = new Date('2026-12-04T12:00:00+08:00')
const ready = (...rows: BusinessRecord[]): MaterialRead => ({ state: 'ready', rows })
const empty: MaterialSnapshot = { materials: ready(), 'material-categories': ready(), inventory: ready(), arrivals: ready(), 'stock-checks': ready() }
const master = ready({ id: 1, code: 'M1', name: '零件甲', unit: '件', safety_stock: 10, category_code: 'A' },
  { id: 2, code: 'M2', name: '材料乙', unit: '米', safety_stock: 2, category_code: '' })
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key
function find(data: MaterialSnapshot | undefined, id: string) {
  const board = materialBoard(data, now, 'six-months')
  const metric = [...board.kpis, ...board.charts, ...board.attention].find(item => item.id === id)
  if (!metric) throw new Error('Missing metric')
  return metric
}
it('真实空集合显示零，缺少来源不冒充空；未知成本和周转不填数', () => {
  expect(find(empty, 'archives').value).toBe(0)
  expect(find(empty, 'stockMaterials').value).toBe(0)
  expect(find(undefined, 'archives').state).toBe('loading')
  for (const id of ['inventoryValue', 'turnover', 'outbound']) {
    expect(find(empty, id).state).toBe('unsupported')
    expect(find(empty, id).value).toBeUndefined()
  }
})
it('库存台账、仓库、正库存物料分别计数，跨单位只分组不混加', () => {
  const data = { ...empty, materials: master, inventory: ready(
    { id: 11, material_id: 1, warehouse: 'A', quantity: '3.5' },
    { id: 12, material_id: 1, warehouse: 'B', quantity: '2.5' },
    { id: 13, material_id: 2, warehouse: 'B', quantity: '7' },
  ) }
  expect(find(data, 'stockEntries').value).toBe(3)
  expect(find(data, 'warehouses').value).toBe(2)
  expect(find(data, 'stockMaterials').value).toBe(2)
  expect(find(data, 'stockUnits').points.map(point => [point.label, point.value])).toEqual([['件', 6], ['米', 7]])
  expect(find(data, 'lowStock').value).toBe(1)
  expect(find(data, 'lowStock').records.map(item => item.record.id)).toEqual([11, 12])
})
it('安全库存比较先跨仓汇总，未建台账物料不按零库存误报', () => {
  const data = { ...empty, materials: master, inventory: ready(
    { id: 1, material_id: 1, warehouse: 'A', quantity: 6 }, { id: 2, material_id: 1, warehouse: 'B', quantity: 5 },
  ) }
  expect(find(data, 'lowStock').value).toBe(0)
  expect(find({ ...empty, materials: master }, 'lowStock').value).toBe(0)
})
it('数量或单位缺失、单位冲突与未匹配物料时不计算库存风险', () => {
  for (const row of [
    { id: 1, material_id: 1, warehouse: 'A' }, { id: 1, material_id: 9, warehouse: 'A', quantity: 2 },
    { id: 1, material_id: 1, warehouse: 'A', quantity: 2, unit: '米' },
  ]) {
    const data = { ...empty, materials: master, inventory: ready(row) }
    expect(find(data, 'lowStock').state).toBe('missing')
    expect(find(data, 'stockUnits').state).toBe('missing')
  }
  expect(find({ ...empty, inventory: ready({ id: 1, quantity: null }) }, 'negativeStock').state).toBe('missing')
})
it('负库存保留告警，不把零安全库存称作缺货，字段未返回不能视为未填', () => {
  const data = { ...empty, materials: ready({ id: 1, safety_stock: 0, unit: '', category_code: '' }),
    inventory: ready({ id: 1, material_id: 1, quantity: -1 }) }
  expect(find(data, 'negativeStock').value).toBe(1)
  expect(find(data, 'missingUnits').value).toBe(1)
  expect(find(data, 'missingSafetyStock').value).toBe(1)
  expect(find(data, 'uncategorized').value).toBe(1)
  expect(find({ ...empty, materials: ready({ id: 1 }) }, 'missingUnits').state).toBe('missing')
})
it('到货按业务月份统计记录，单位数量为全局；日期无时区不猜测', () => {
  const data = { ...empty, materials: master, arrivals: ready(
    { id: 1, material_id: 1, arrived_qty: '1.25', arrived_date: '2026-11-30T16:00:00Z' },
    { id: 2, material_id: 2, arrived_qty: 8, arrived_date: '2026-07-01' },
  ) }
  expect(find(data, 'arrivalTrend').points.find(point => point.label === '2026-12')?.value).toBe(1)
  expect(find(data, 'arrivalUnits').points.map(point => point.value)).toEqual([1.25, 8])
  expect(materialDate('2026-12-01 08:00:00')).toBeUndefined()
  expect(materialDate('2026-02-30')).toBeUndefined()
  expect(materialMonths(new Date('2027-01-01T00:00:00+08:00'), 'six-months')).toEqual([
    '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01',
  ])
})
it('盘点按北京当天判逾期，未知状态和缺计划日期阻止推算', () => {
  const data = { ...empty, 'stock-checks': ready(
    { id: 1, status: 'pending', planned_date: '2026-12-03' }, { id: 2, status: 'completed', planned_date: '2026-12-01' },
    { id: 3, status: 'draft', planned_date: '2026-12-04' },
  ) }
  expect(find(data, 'overdueChecks').value).toBe(1)
  expect(find({ ...data, 'stock-checks': ready({ id: 1, status: 'new_status' }) }, 'overdueChecks').state).toBe('missing')
  expect(find({ ...data, 'stock-checks': ready({ id: 1, status: 'pending' }) }, 'overdueChecks').state).toBe('missing')
})
it('台账页码每组最多十页，库存风险关注项映射到对应台账并支持下钻', () => {
  expect(materialPageNumbers(1, 25)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  expect(materialPageNumbers(10, 25)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  expect(materialPageNumbers(11, 25)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  expect(materialPageNumbers(25, 25)).toEqual([21, 22, 23, 24, 25])
  expect(materialPageNumbers(1, 0)).toEqual([])
  expect(materialRiskTarget('lowStock')).toEqual({ tab: 'inventory', sub: 'inventory' })
  expect(materialRiskTarget('missingUnits')).toEqual({ tab: 'inventory', sub: 'materials' })
  expect(materialRiskTarget('overdueChecks')).toEqual({ tab: 'stock-checks', sub: 'checks' })
  expect(materialRiskTarget('outbound')).toBeUndefined()
})
it('分类中文来自目录，下钻按表去重并保留跨仓台账，数量排序在分页前执行', () => {
  const data = { ...empty, materials: master, 'material-categories': ready({ id: 1, code: 'A', name: '结构件' }) }
  const category = find(data, 'categories')
  expect(materialPointLabel(category, 'A', data, t)).toBe('结构件')
  const row = { resource: 'inventory' as const, record: { id: 1, material_id: 1, quantity: 2 } }
  const rows = materialDetailRows([row, row, { resource: 'inventory', record: { id: 2, material_id: 1, quantity: 12 } },
    { resource: 'materials', record: { id: 1, name: '零件甲', status: 1 } }], data, t, { key: 'quantity', direction: 'desc' })
  expect(rows).toHaveLength(3)
  expect(rows[0]?.cells.quantity).toBe(12)
  expect(rows[0]?.cells.unit).toBe('件')
})
