/** 五页详情的字段映射与排序，使用明确的后台响应形状验证。 */
import { expect, it } from 'vitest'
import { detailMissingKey, projectDetailView, projectResourceErrorKey, sortDetailRows } from '../src/client/modules/platform-home/project-detail-viewmodel.ts'
import type { ProjectDetailData } from '../src/client/modules/platform-home/project-detail-model.ts'

it('各资源只映射当前项目记录，缺失字段保留空值', () => {
  const data: ProjectDetailData = {
    budgets: { data: { summary: { budget_total: 1000, actual_total: 300 }, items: [{ category_name: '材料', budget_amount: 500 }] }, failed: false },
    'finance-summary': { data: { contract_amount: 1500, gross_margin: 200 }, failed: false },
    'purchase-orders': { data: { items: [{ code: 'PO-1', supplier_name: '供应商甲',
      total_amount: 1200, promised_date: '2026-12-12', remark: '演练订单' }], total: 31 }, failed: false },
    milestones: { data: { items: [{ name: '验收', plan_date: '2026-12-01' }] }, failed: false },
    gates: { data: { items: [] }, failed: false },
    stakeholders: { data: { items: [{ name: '张先生', role: '决策人' }] }, failed: false },
    documents: { data: { items: [{ name: '项目计划' }], total: 2 }, failed: false },
    reports: { data: { items: [{ title: '项目周报', updated_at: '2026-11-30T16:00:00Z' }], total: 3 }, failed: false },
  }
  const view = projectDetailView({ code: 'A', name: '项目甲', stage: 'execution', status: 'active' }, data)
  expect(view.cost.budget).toBe(1000)
  expect(view.cost.actual).toBe(300)
  expect(view.cost.rows[0]?.cells[0]?.value).toBe('材料')
  expect(view.procurement.rows[0]?.cells[2]?.value).toBe('供应商甲')
  expect(view.procurement.rows[0]?.cells.map(cell => cell.value)).toEqual([
    'PO-1', '演练订单', '供应商甲', 1200, '2026-12-12', undefined,
  ])
  expect(view.procurement.total).toBe(31)
  expect(view.progress.stages[0]?.name).toBe('验收')
  expect(view.progress.currentStageKey).toBe('prj.stage.execution')
  expect(view.relations.rows[0]?.cells[0]?.value).toBe('张先生')
  expect(view.documents.rows.map(row => row.cells[0]?.value)).toEqual(['项目计划', '项目周报'])
  expect(view.documents.total).toBe(5)
  expect(view.documents.rows[1]?.cells[3]?.value).toBe('2026-12-01 00:00:00')
  expect(view.cost.committed).toBeUndefined()
})

it('缺值档位由视图模型区分已有接口与待接入能力', () => {
  expect(detailMissingKey('prj.detail.contract')).toBe('prj.detail.ready')
  expect(detailMissingKey('prj.detail.inTransit')).toBe('prj.detail.notConnected')
  expect(detailMissingKey('prj.detail.orderContent')).toBe('prj.detail.pending')
  expect(projectResourceErrorKey({ failed: true, status: 403 })).toBe('prj.detail.denied')
  expect(projectResourceErrorKey({ failed: true, status: 502 })).toBe('prj.detail.unavailable')
})

it('排序只调整视图行顺序，数值列按数值大小比较', () => {
  const rows = [
    { id: 'a', cells: [{ value: '甲' }, { value: 10 }] },
    { id: 'b', cells: [{ value: '乙' }, { value: 2 }] },
  ]
  expect(sortDetailRows(rows, 1, false).map(row => row.id)).toEqual(['b', 'a'])
  expect(sortDetailRows(rows, 1, true).map(row => row.id)).toEqual(['a', 'b'])
  expect(rows[0]?.id).toBe('a')
})
