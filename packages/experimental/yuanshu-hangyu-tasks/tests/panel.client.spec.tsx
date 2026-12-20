// @vitest-environment jsdom
/** 航宇待办展示与视图模型验证；数据均为测试夹具。 */
import { Context } from '@deepseek-ai/cordis'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { LocaleScope, type LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { afterEach, expect, it, vi } from 'vitest'
import { Panel } from '../src/client/Panel.tsx'
import { en, zh } from '../src/client/locales.ts'
import { defaultColumnWidths, todoViewModel } from '../src/client/viewmodel.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const localeContext = await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
  return localeContext
})

const contexts: Context[] = []
afterEach(async () => {
  cleanup()
  await Promise.all(contexts.splice(0).map(ctx => ctx.fiber.dispose()))
})
function createLocale(active: 'zh' | 'en' = 'zh') {
  const ctx = new Context()
  contexts.push(ctx)
  const locale = new LocaleRuntime(ctx)
  locale.register('yuanshu.hangyuTasks', 'en', { ...en })
  locale.register('yuanshu.hangyuTasks', 'zh', { ...zh })
  if (locale.getSnapshot().active !== active) locale.setLocale(active)
  return locale
}
function renderPanel(props: Parameters<typeof Panel>[0], locale: LocaleRuntime) {
  return render(<LocaleScope locale={locale} namespace="yuanshu.hangyuTasks"><Panel {...props} /></LocaleScope>)
}
const controls = { widths: [142, 76, 76, 98, 98, 72], resize: vi.fn(), editing: undefined,
  edit: vi.fn(), save: vi.fn(), select: vi.fn(), onToggle: vi.fn(), onRemove: vi.fn(), onRefresh: vi.fn() }

it('真实空清单显示空态，加载阶段不展示未完成数量', () => {
  const locale = createLocale()
  const result = renderPanel({ ...controls, value: todoViewModel([]), state: 'loading' }, locale)
  expect(screen.queryByText('待跟进事项')).toBeNull()
  result.rerender(<LocaleScope locale={locale} namespace="yuanshu.hangyuTasks">
    <Panel {...controls} value={todoViewModel([])} state="ready" /></LocaleScope>)
  expect(screen.getByRole('region', { name: '待办事项' })).toBeDefined()
  expect(screen.getByText('暂无待办事项。')).toBeDefined()
})

const item = { id: 'a', title: '例会', note: null, done: false, remindedAt: null,
  createdAt: '2026-12-10T08:00:00Z', updatedAt: '2026-12-12T16:00:00Z', dueAt: '2026-12-12T17:00:00Z' }
const now = Date.parse('2026-12-12T18:00:00Z')
it('优先级独立显示，按紧急程度排列，未设置的事项排在最后', () => {
  const value = todoViewModel([item, { ...item, id: 'b', priority: 'P1' }, { ...item, id: 'c', priority: 'P0' }],
    { sort: 'priority', descending: true }, now)
  expect(value.rows.map(row => row.priorityLabel)).toEqual(['P0', 'P1', '未设置'])
  renderPanel({ ...controls, value, state: 'ready' }, createLocale())
  expect(screen.getByRole('cell', { name: 'P0' })).toBeDefined()
  expect(screen.getAllByRole('cell', { name: '例会' })).toHaveLength(3)
})
it('按北京时间筛选和统计，已完成风险不再计入待处理风险', () => {
  const items = [item, { ...item, id: 'b', title: '风险', done: true },
    { ...item, id: 'c', title: '里程碑', updatedAt: '2026-12-12T17:00:00Z' }]
  const value = todoViewModel(items, {}, now)
  expect(value.cards.map(card => card.count)).toEqual([2, 1, 0, 1])
  expect(value.recent[0]?.id).toBe('c')
  expect(todoViewModel(items, { status: '今日到期', kind: '会议' }, now).rows.map(row => row.id)).toEqual(['a'])
  expect(todoViewModel(items, { status: '已逾期' }, now).rows).toHaveLength(2)
  expect(todoViewModel(items, { sort: 'updatedAt', descending: true }, now).rows[0]?.id).toBe('c')
})

it('筛选和编辑使用当前行，保存失败后保留输入', () => {
  const locale = createLocale()
  const value = todoViewModel([item], {}, now)
  const result = renderPanel({ ...controls, value, state: 'ready' }, locale)
  fireEvent.click(screen.getByRole('button', { name: '会议' }))
  expect(controls.select).toHaveBeenCalledWith({ kind: '会议' })
  fireEvent.click(screen.getByLabelText('编辑待办'))
  expect(controls.edit).toHaveBeenCalledWith('a')
  result.rerender(<LocaleScope locale={locale} namespace="yuanshu.hangyuTasks">
    <Panel {...controls} editing="a" value={value} state="ready" /></LocaleScope>)
  fireEvent.change(screen.getByLabelText('事项名称'), { target: { value: '周会' } })
  fireEvent.change(screen.getByLabelText('优先级'), { target: { value: 'P0' } })
  fireEvent.click(screen.getByText('保存'))
  expect(controls.save).toHaveBeenCalledWith(value.rows[0], { title: '周会', note: null, priority: 'P0' })
  result.rerender(<LocaleScope locale={locale} namespace="yuanshu.hangyuTasks">
    <Panel {...controls} editing="a" value={value} state="ready" error="更新失败" /></LocaleScope>)
  expect(screen.getByDisplayValue('周会')).toBeDefined()
})

it('列宽按内容估算，事项名称列自适应占用剩余宽度', () => {
  const value = todoViewModel([item, { ...item, id: 'b', priority: 'P1' }], {}, now)
  const widths = defaultColumnWidths(value)
  expect(widths).toHaveLength(6)
  expect(widths[0]).toBe(0)
  expect(widths[1]).toBeLessThan(110)
  const result = renderPanel({ ...controls, widths, value, state: 'ready' }, createLocale())
  const cols = Array.from(result.container.querySelectorAll('col'))
  expect(cols[0]?.style.width).toBe('')
  expect(cols[1]?.style.width).not.toBe('')
  expect(result.container.querySelector('table')?.style.minWidth).toBeTruthy()
})

it('被截断的内容悬停时显示完整 tooltip', async () => {
  class Observer { observe(): void {} unobserve(): void {} disconnect(): void {} }
  vi.stubGlobal('ResizeObserver', Observer)
  try {
    const long = { ...item, id: 'long', title: '超长待办事项标题'.repeat(10), note: '超长备注内容'.repeat(20) }
    renderPanel({ ...controls, value: todoViewModel([long], {}, now), state: 'ready' }, createLocale())
    const cell = document.querySelector<HTMLElement>('tbody td')
    if (!cell) throw new Error('缺少待办单元格')
    let clipped = false
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
      return clipped && this === cell ? 400 : 80
    })
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(80)
    fireEvent.pointerEnter(cell)
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.pointerLeave(cell)
    clipped = true
    fireEvent.pointerEnter(cell)
    await vi.waitFor(() => {
      expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('超长待办事项标题')
    })
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('超长备注内容')
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

it('只按未完成条目计数并将截止时间转换为北京时间', () => {
  const value = todoViewModel([{
    id: 'fixture', title: '测试航宇待办', note: null, dueAt: '2026-12-13T00:00:00Z',
    done: false, remindedAt: null, createdAt: '', updatedAt: '',
  }])
  expect(value.openCount).toBe(1)
  expect(value.rows[0]?.dueText).toContain('08:00:00')
})

it('英文待办标题与备注按关键词归入对应类型', () => {
  const en = createLocale('en')
  const bound = en.bind('yuanshu.hangyuTasks')
  const translate: LocaleText = (key, params) =>
    bound(key as Parameters<typeof bound>[0], params)
  const items = [
    { ...item, id: 'risk', title: 'Risk: Verify handover', note: null },
    { ...item, id: 'milestone', title: 'Milestone: Review batches', note: null },
    { ...item, id: 'meeting', title: 'Meeting: Review contract terms', note: null },
    { ...item, id: 'document', title: 'Document: Confirm inspection list', note: null },
    { ...item, id: 'task', title: 'Follow up on replenishment arrivals', note: null },
    { ...item, id: 'maintenance', title: 'Review equipment maintenance window', note: null },
  ]
  const value = todoViewModel(items, {}, now, translate)
  expect(Object.fromEntries(value.rows.map(row => [row.id, row.kind]))).toEqual({
    risk: '风险', milestone: '里程碑', meeting: '会议', document: '文档', task: '任务', maintenance: '任务',
  })
})

it('切换语言后已挂载的面板立即显示英文文案', () => {
  const locale = createLocale('zh')
  const bound = locale.bind('yuanshu.hangyuTasks')
  const value = todoViewModel([item], {}, now, (key, params) => bound(key as Parameters<typeof bound>[0], params))
  renderPanel({ ...controls, value, state: 'ready' }, locale)
  expect(screen.getByRole('region', { name: '待办事项' })).toBeDefined()
  act(() => { locale.setLocale('en') })
  expect(screen.getByRole('region', { name: 'Todos' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Meeting' })).toBeDefined()
})
