/** 工作台日程视图模型测试：月份分组、日期确认边界、原始 detail 保留、占位符与分区提示。 */
import { expect, it } from 'vitest'
import type { WorkbenchCalendarSnapshot } from '../src/client/model.ts'
import {
  buildWorkbenchCalendarAgenda,
  buildWorkbenchCalendarViewModel,
  defaultWorkbenchCalendarMonth,
  shiftMonthKey,
} from '../src/client/viewmodel.ts'

const READY_SNAPSHOT: WorkbenchCalendarSnapshot = {
  calendar: {
    state: 'ready',
    data: [
      { title: 'M1 样机验证', detail: '计划日期 · 2026-12-25 · 责任人 张工' },
      { title: 'M2 试产', detail: '2026-11-03' },
      { title: 'M3 待定里程碑', detail: '待与客户确认 12 月下旬' },
      { title: 'M4 非法日期', detail: '2026-02-31 计划' },
    ],
  },
  assistant: {
    state: 'ready',
    data: [
      { kind: 'risk', id: 1, title: '采购交付延期', code: 'R-001', project: 'PRJ-007', owner: '采购部', deadline: '2026-12-22', status: 'open' },
      { kind: 'task', id: 1, title: '确认备选供应商计划' },
      { kind: 'task', id: 2, title: '准备评审材料', deadline: '2026-12-22T08:00:00+08:00' },
    ],
  },
}

it('按月份分组并按确认日期升序排列，无法确认日期的条目放入末尾分组且保留原始文本', () => {
  const model = buildWorkbenchCalendarViewModel(READY_SNAPSHOT)
  expect(model.sourceText).toBe('来源：岗位工作台投影 A')
  expect(model.milestoneCount).toBe(4)
  expect(model.assistantCount).toBe(3)
  expect(model.totalCount).toBe(7)
  expect(model.groups.map(group => group.label)).toEqual(['2026 年 11 月', '2026 年 12 月', '日期待确认'])

  const december = model.groups[1]
  expect(december?.entries.map(entry => entry.title)).toEqual([
    '采购交付延期',
    '准备评审材料',
    'M1 样机验证',
  ])
  expect(december?.entries[0]?.dateText).toBe('2026-12-22')
  expect(december?.entries[2]?.dateText).toBe('2026-12-25')
  expect(december?.entries[2]?.fields).toEqual([
    { label: '详情', value: '计划日期 · 2026-12-25 · 责任人 张工' },
  ])

  const undated = model.groups[2]
  expect(undated?.entries.map(entry => entry.title)).toEqual([
    'M3 待定里程碑',
    'M4 非法日期',
    '确认备选供应商计划',
  ])
  expect(undated?.entries[0]?.date).toBeUndefined()
  expect(undated?.entries[0]?.dateText).toBe('日期待确认')
  expect(undated?.entries[0]?.fields[0]?.value).toBe('待与客户确认 12 月下旬')
  expect(undated?.entries[1]?.fields[0]?.value).toBe('2026-02-31 计划')
  expect(undated?.entries[2]?.fields).toContainEqual({ label: '截止时间', value: '— — —' })
})

it('风险与任务条目保留原始字段，缺失字段显示占位符，跨类别同 id 的条目键不冲突', () => {
  const model = buildWorkbenchCalendarViewModel(READY_SNAPSHOT)
  const keys = model.groups.flatMap(group => group.entries.map(entry => entry.key))
  expect(new Set(keys).size).toBe(keys.length)
  const risk = model.groups.flatMap(group => group.entries).find(entry => entry.key === 'assistant:risk:1')
  expect(risk?.kindLabel).toBe('风险')
  expect(risk?.fields).toEqual([
    { label: '编号', value: 'R-001' },
    { label: '项目', value: 'PRJ-007' },
    { label: '负责人', value: '采购部' },
    { label: '截止时间', value: '2026-12-22' },
    { label: '状态', value: 'open' },
  ])
  const task = model.groups.flatMap(group => group.entries).find(entry => entry.key === 'assistant:task:1')
  expect(task?.kindLabel).toBe('任务')
  expect(task?.fields).toEqual([
    { label: '编号', value: '— — —' },
    { label: '项目', value: '— — —' },
    { label: '负责人', value: '— — —' },
    { label: '截止时间', value: '— — —' },
    { label: '状态', value: '— — —' },
  ])
})

it('分区无权限或失败时给出明确提示，未就绪分区不计入条数', () => {
  const model = buildWorkbenchCalendarViewModel({
    calendar: { state: 'denied' },
    assistant: { state: 'ready', data: [{ kind: 'risk', id: 1, title: '采购交付延期', deadline: '2026-12-22' }] },
  })
  expect(model.milestoneCount).toBeUndefined()
  expect(model.assistantCount).toBe(1)
  expect(model.totalCount).toBe(1)
  expect(model.notices).toEqual([
    { key: 'calendar', text: '当前账号无权读取里程碑，请联系管理员开通权限。' },
  ])
  expect(model.emptyText).toBeUndefined()

  const failure = buildWorkbenchCalendarViewModel({
    calendar: { state: 'failure' },
    assistant: { state: 'login-required' },
  })
  expect(failure.totalCount).toBe(0)
  expect(failure.notices).toEqual([
    { key: 'calendar', text: '里程碑读取失败，请稍后刷新重试。' },
    { key: 'assistant', text: '未登录或登录已失效，请先登录后查看风险与任务。' },
  ])
  expect(failure.emptyText).toBeUndefined()
})

it('已就绪分区为空时给出真实空态，区分全部就绪与存在未就绪来源', () => {
  const allReady = buildWorkbenchCalendarViewModel({
    calendar: { state: 'ready', data: [] },
    assistant: { state: 'ready', data: [] },
  })
  expect(allReady.totalCount).toBe(0)
  expect(allReady.groups).toEqual([])
  expect(allReady.emptyText).toBe('宿主岗位工作台投影未返回里程碑或任务/风险截止事项；此处只展示投影实际返回的数据，不补造日程。')

  const partial = buildWorkbenchCalendarViewModel({
    calendar: { state: 'ready', data: [] },
    assistant: { state: 'denied' },
  })
  expect(partial.notices).toEqual([
    { key: 'assistant', text: '当前账号无权读取风险与任务，请联系管理员开通权限。' },
  ])
  expect(partial.emptyText).toBe('当前已读取的投影未返回任何事项；未就绪来源见上方提示，不补造日程。')
})

it('条目按类型带语义色调，月历按周一开头补齐整周并只把已确认日期放入对应日期格', () => {
  const model = buildWorkbenchCalendarViewModel(READY_SNAPSHOT)
  expect(model.entries.find(entry => entry.kind === 'risk')?.tone).toBe('danger')
  expect(model.entries.find(entry => entry.kind === 'task')?.tone).toBe('warn')
  expect(model.entries.find(entry => entry.kind === 'milestone')?.tone).toBe('accent')

  const agenda = buildWorkbenchCalendarAgenda(model, '2026-12', '2026-12-19')
  expect(agenda.month.title).toBe('2026 年 12 月')
  expect(agenda.month.cells.length % 7).toBe(0)
  const dec22 = agenda.month.cells.find(cell => cell?.iso === '2026-12-22')
  expect(dec22?.entries.map(entry => entry.title)).toEqual(['采购交付延期', '准备评审材料'])
  const dec25 = agenda.month.cells.find(cell => cell?.iso === '2026-12-25')
  expect(dec25?.entries.map(entry => entry.title)).toEqual(['M1 样机验证'])
  expect(agenda.month.cells.find(cell => cell?.iso === '2026-11-03')).toBeUndefined()
  expect(agenda.todayEntries).toEqual([])
  expect(agenda.upcomingEntries.map(entry => entry.title)).toEqual(['采购交付延期', '准备评审材料', 'M1 样机验证'])
  expect(agenda.undatedEntries.map(entry => entry.title)).toEqual(['M3 待定里程碑', 'M4 非法日期', '确认备选供应商计划'])
  expect(agenda.selected).toBeUndefined()

  const dayAgenda = buildWorkbenchCalendarAgenda(model, '2026-12', '2026-12-22', 'assistant:risk:1')
  expect(dayAgenda.todayEntries.map(entry => entry.title)).toEqual(['采购交付延期', '准备评审材料'])
  expect(dayAgenda.selected?.title).toBe('采购交付延期')
  expect(dayAgenda.month.cells.find(cell => cell?.iso === '2026-12-22')?.isToday).toBe(true)
})

it('默认月份优先今日月份，否则取距今日最近的已确认日期月份；月份键可跨年平移', () => {
  const model = buildWorkbenchCalendarViewModel(READY_SNAPSHOT)
  expect(defaultWorkbenchCalendarMonth(model, '2026-12-19')).toBe('2026-12')
  expect(defaultWorkbenchCalendarMonth(model, '2027-03-05')).toBe('2026-12')
  expect(defaultWorkbenchCalendarMonth(buildWorkbenchCalendarViewModel({
    calendar: { state: 'ready', data: [] },
    assistant: { state: 'ready', data: [] },
  }), '2026-12-19')).toBe('2026-12')
  expect(shiftMonthKey('2026-12', 1)).toBe('2027-01')
  expect(shiftMonthKey('2026-01', -1)).toBe('2025-12')
  expect(shiftMonthKey('bad', 1)).toBe('bad')
})
