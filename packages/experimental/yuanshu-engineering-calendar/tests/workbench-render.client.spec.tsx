// @vitest-environment jsdom
/** 工作台日程展示组件渲染测试：月历与列表切换、来源标签、详情/今日/近期面板与状态提示，不访问真实网络。 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { WorkbenchCalendarSnapshot } from '../src/client/model.ts'
import {
  buildWorkbenchCalendarAgenda,
  buildWorkbenchCalendarViewModel,
  type WorkbenchCalendarAgendaView,
} from '../src/client/viewmodel.ts'
import { WorkbenchCalendarView } from '../src/client/components/WorkbenchCalendarView.tsx'

const SNAPSHOT: WorkbenchCalendarSnapshot = {
  calendar: {
    state: 'ready',
    data: [{ title: 'M1 样机验证', detail: '计划日期 · 2026-12-25 · 责任人 张工' }],
  },
  assistant: {
    state: 'ready',
    data: [
      { kind: 'risk', id: 1, title: '采购交付延期', code: 'R-001', project: 'PRJ-007', owner: '采购部', deadline: '2026-12-22', status: 'open' },
      { kind: 'task', id: 2, title: '确认备选供应商计划' },
    ],
  },
}

function agendaFor(selectedKey?: string): WorkbenchCalendarAgendaView {
  return buildWorkbenchCalendarAgenda(buildWorkbenchCalendarViewModel(SNAPSHOT), '2026-12', '2026-12-19', selectedKey)
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('默认以月历展示事项、图例、今日安排与近期事项，点击条目与切换视图触发回调', () => {
  const onRefresh = vi.fn()
  const onViewModeChange = vi.fn()
  const onShiftMonth = vi.fn()
  const onToday = vi.fn()
  const onSelectEntry = vi.fn()
  render(
    <WorkbenchCalendarView
      state={{ kind: 'ready', model: buildWorkbenchCalendarViewModel(SNAPSHOT) }}
      agenda={agendaFor()}
      viewMode="calendar"
      onViewModeChange={onViewModeChange}
      onShiftMonth={onShiftMonth}
      onToday={onToday}
      onSelectEntry={onSelectEntry}
      onRefresh={onRefresh}
    />,
  )

  expect(screen.getByText('共 3 条')).toBeTruthy()
  expect(screen.getByText('里程碑 1 条')).toBeTruthy()
  expect(screen.getByText('风险与任务 2 条')).toBeTruthy()
  expect(screen.getAllByText('来源：岗位工作台投影 A').length).toBeGreaterThan(0)
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '日期待确认' })).toBeTruthy()
  const legend = within(screen.getByRole('note', { name: '日历图例' }))
  expect(legend.getByText('风险')).toBeTruthy()
  expect(legend.getByText('任务截止')).toBeTruthy()
  expect(legend.getByText('里程碑')).toBeTruthy()
  expect(legend.getByText(/办理请回到来源工作台，不在此写入/u)).toBeTruthy()
  expect(screen.getByRole('heading', { name: '今日安排' })).toBeTruthy()
  expect(screen.getByText('今天没有授权范围内的日程。')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '近期事项' })).toBeTruthy()
  expect(screen.getByText('2 项')).toBeTruthy()

  const chip = screen.getByRole('button', { name: 'M1 样机验证' })
  fireEvent.click(chip)
  expect(onSelectEntry).toHaveBeenCalledWith('milestone:0')
  fireEvent.click(screen.getByRole('button', { name: '列表视图' }))
  expect(onViewModeChange).toHaveBeenCalledWith('list')
  fireEvent.click(screen.getByRole('button', { name: '下月 ›' }))
  expect(onShiftMonth).toHaveBeenCalledWith(1)
  fireEvent.click(screen.getByRole('button', { name: '今天' }))
  expect(onToday).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: '刷新' }))
  expect(onRefresh).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('button', { name: /保存|删除|新增/u })).toBeNull()
})

it('选中事项时右侧展示来源字段详情与返回入口，不提供写操作', () => {
  const onSelectEntry = vi.fn()
  render(
    <WorkbenchCalendarView
      state={{ kind: 'ready', model: buildWorkbenchCalendarViewModel(SNAPSHOT) }}
      agenda={agendaFor('milestone:0')}
      viewMode="calendar"
      selectedKey="milestone:0"
      onViewModeChange={() => undefined}
      onShiftMonth={() => undefined}
      onToday={() => undefined}
      onSelectEntry={onSelectEntry}
      onRefresh={() => undefined}
    />,
  )
  const detail = within(screen.getByRole('complementary', { name: '事项详情' }))
  expect(detail.getByText('计划日期 · 2026-12-25 · 责任人 张工')).toBeTruthy()
  expect(detail.getByText('2026-12-25 · 来源：岗位工作台投影 A')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '返回今日安排' }))
  expect(onSelectEntry).toHaveBeenCalledWith('milestone:0')
})

it('列表视图按月份与日期待确认分组展示原始字段，不提供写操作', () => {
  render(
    <WorkbenchCalendarView
      state={{ kind: 'ready', model: buildWorkbenchCalendarViewModel(SNAPSHOT) }}
      viewMode="list"
      onViewModeChange={() => undefined}
      onShiftMonth={() => undefined}
      onToday={() => undefined}
      onSelectEntry={() => undefined}
      onRefresh={() => undefined}
    />,
  )
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '日期待确认' })).toBeTruthy()
  expect(screen.getByText('详情：计划日期 · 2026-12-25 · 责任人 张工')).toBeTruthy()
  expect(screen.getByText('状态：open')).toBeTruthy()
  expect(screen.getAllByText('2026-12-22').length).toBeGreaterThan(0)
  expect(screen.getAllByText(/— — —/u).length).toBeGreaterThan(0)
  expect(screen.getByText(/办理请回到来源工作台，不在此写入/u)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /保存|删除|新增/u })).toBeNull()
})

it('如实展示加载、未登录、读取失败状态，并支持重新读取', () => {
  const callbacks = {
    onViewModeChange: () => undefined,
    onShiftMonth: () => undefined,
    onToday: () => undefined,
    onSelectEntry: () => undefined,
  }
  const first = render(<WorkbenchCalendarView state={{ kind: 'loading' }} viewMode="calendar" {...callbacks} onRefresh={() => undefined} />)
  expect(screen.getByText('正在读取工作台日程……')).toBeTruthy()
  first.unmount()

  const login = render(<WorkbenchCalendarView state={{ kind: 'login-required' }} viewMode="calendar" {...callbacks} onRefresh={() => undefined} />)
  expect(screen.getByText('未登录或登录已失效，请先登录后再查看工作台日程。')).toBeTruthy()
  login.unmount()

  const onRefresh = vi.fn()
  render(<WorkbenchCalendarView state={{ kind: 'failure' }} viewMode="calendar" {...callbacks} onRefresh={onRefresh} />)
  expect(screen.getByText('工作台日程读取失败，请稍后刷新重试。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '重新读取' }))
  expect(onRefresh).toHaveBeenCalledTimes(1)
})

it('分区未就绪时展示明确提示，已就绪分区为空时展示真实空态且不伪造条目', () => {
  const callbacks = {
    onViewModeChange: () => undefined,
    onShiftMonth: () => undefined,
    onToday: () => undefined,
    onSelectEntry: () => undefined,
    onRefresh: () => undefined,
  }
  const partialModel = buildWorkbenchCalendarViewModel({ calendar: { state: 'denied' }, assistant: { state: 'ready', data: [] } })
  const partial = render(
    <WorkbenchCalendarView
      state={{ kind: 'ready', model: partialModel }}
      agenda={buildWorkbenchCalendarAgenda(partialModel, '2026-12', '2026-12-19')}
      viewMode="calendar"
      {...callbacks}
    />,
  )
  expect(screen.getByText('当前账号无权读取里程碑，请联系管理员开通权限。')).toBeTruthy()
  expect(screen.getByText('当前已读取的投影未返回任何事项；未就绪来源见上方提示，不补造日程。')).toBeTruthy()
  expect(screen.getByText('共 0 条')).toBeTruthy()
  expect(screen.queryByText('里程碑 0 条')).toBeNull()
  partial.unmount()

  const emptyModel = buildWorkbenchCalendarViewModel({ calendar: { state: 'ready', data: [] }, assistant: { state: 'ready', data: [] } })
  render(
    <WorkbenchCalendarView
      state={{ kind: 'ready', model: emptyModel }}
      agenda={buildWorkbenchCalendarAgenda(emptyModel, '2026-12', '2026-12-19')}
      viewMode="calendar"
      {...callbacks}
    />,
  )
  expect(screen.getByText('宿主岗位工作台投影未返回里程碑或任务/风险截止事项；此处只展示投影实际返回的数据，不补造日程。')).toBeTruthy()
})
