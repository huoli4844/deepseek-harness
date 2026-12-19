/** 岗位工作台事项视图模型测试：类别与关键词筛选、状态标签、占位符与真实空态说明。 */
import { expect, it } from 'vitest'
import type { WorkbenchHomeSnapshot } from '../src/client/model.ts'
import { buildWorkbenchItemsViewModel } from '../src/client/viewmodel.ts'

const SNAPSHOT: WorkbenchHomeSnapshot = {
  name: '少仕制造运营工作台',
  items: [
    {
      kind: 'risk',
      id: 1,
      title: '采购交付延期',
      code: 'R-001',
      project: 'PRJ-007',
      owner: '采购部',
      deadline: '2026-12-22',
      status: 'open',
    },
    { kind: 'task', id: 1, title: '确认备选供应商计划', code: 'T-002', project: 'PRJ-007', owner: '项目经理' },
    { kind: 'risk', id: 3, title: '资金回款风险', status: 'high' },
  ],
}

it('汇总真实条数并默认选中第一条，跨类别同 id 的事项键不冲突', () => {
  const model = buildWorkbenchItemsViewModel(SNAPSHOT)
  expect(model.workbenchName).toBe('少仕制造运营工作台')
  expect(model.sourceText).toBe('来源：岗位工作台投影 A')
  expect(model.totalCount).toBe(3)
  expect(model.filters).toEqual([
    { id: 'all', label: '全部', count: 3 },
    { id: 'risk', label: '风险', count: 2 },
    { id: 'task', label: '任务', count: 1 },
  ])
  expect(model.items.map(item => item.key)).toEqual(['risk:1', 'task:1', 'risk:3'])
  expect(model.selected?.key).toBe('risk:1')
  expect(model.selected?.fields).toEqual([
    { label: '类别', value: '风险' },
    { label: '编号', value: 'R-001' },
    { label: '项目', value: 'PRJ-007' },
    { label: '负责人', value: '采购部' },
    { label: '截止时间', value: '2026-12-22' },
    { label: '状态', value: 'open' },
  ])
  expect(model.emptyText).toBeUndefined()
})

it('缺失字段在状态标签与详情中显示占位符', () => {
  const model = buildWorkbenchItemsViewModel(SNAPSHOT, { selectedKey: 'task:1' })
  expect(model.selected?.statusText).toBe('— — —')
  expect(model.selected?.meta).toEqual(['T-002', 'PRJ-007', '项目经理'])
  expect(model.selected?.fields).toEqual([
    { label: '类别', value: '任务' },
    { label: '编号', value: 'T-002' },
    { label: '项目', value: 'PRJ-007' },
    { label: '负责人', value: '项目经理' },
    { label: '截止时间', value: '— — —' },
    { label: '状态', value: '— — —' },
  ])
})

it('按风险/任务类别筛选，并在当前选中项不可见时回退到首条可见事项', () => {
  const riskOnly = buildWorkbenchItemsViewModel(SNAPSHOT, { kind: 'risk' })
  expect(riskOnly.items.map(item => item.key)).toEqual(['risk:1', 'risk:3'])
  expect(riskOnly.selected?.key).toBe('risk:1')

  const taskOnly = buildWorkbenchItemsViewModel(SNAPSHOT, { kind: 'task' })
  expect(taskOnly.items.map(item => item.key)).toEqual(['task:1'])
  expect(taskOnly.selected?.key).toBe('task:1')

  const fallback = buildWorkbenchItemsViewModel(SNAPSHOT, { kind: 'risk', selectedKey: 'task:1' })
  expect(fallback.selected?.key).toBe('risk:1')
})

it('关键词本地过滤覆盖标题、编号、项目、负责人与状态，并忽略大小写与首尾空白', () => {
  expect(buildWorkbenchItemsViewModel(SNAPSHOT, { query: ' 采购 ' }).items.map(item => item.key)).toEqual(['risk:1'])
  expect(buildWorkbenchItemsViewModel(SNAPSHOT, { query: 't-002' }).items.map(item => item.key)).toEqual(['task:1'])
  expect(buildWorkbenchItemsViewModel(SNAPSHOT, { query: '项目经理' }).items.map(item => item.key)).toEqual(['task:1'])
  expect(buildWorkbenchItemsViewModel(SNAPSHOT, { query: 'HIGH' }).items.map(item => item.key)).toEqual(['risk:3'])

  const filteredOut = buildWorkbenchItemsViewModel(SNAPSHOT, { query: '不存在的事项' })
  expect(filteredOut.items).toEqual([])
  expect(filteredOut.selected).toBeUndefined()
  expect(filteredOut.emptyText).toBe('当前筛选条件下没有符合条件的工作台事项，可调整类别或关键词。')
  expect(filteredOut.totalCount).toBe(3)
})

it('投影未返回任何事项时给出真实空态说明，不编造事项', () => {
  const model = buildWorkbenchItemsViewModel({ name: '', items: [] })
  expect(model.items).toEqual([])
  expect(model.selected).toBeUndefined()
  expect(model.totalCount).toBe(0)
  expect(model.filters.map(option => option.count)).toEqual([0, 0, 0])
  expect(model.emptyText).toBe('当前岗位工作台投影未返回风险或任务事项；此处只展示宿主投影实际返回的数据，不补造事项。')
})
