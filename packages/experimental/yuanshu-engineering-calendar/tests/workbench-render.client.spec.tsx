// @vitest-environment jsdom
/** 工作台日程展示组件渲染测试：来源标签、条数、分组、状态提示与刷新，不访问真实网络。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { WorkbenchCalendarSnapshot } from '../src/client/model.ts'
import { buildWorkbenchCalendarViewModel } from '../src/client/viewmodel.ts'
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

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('渲染来源标签、真实条数、月份分组、确认日期与日期待确认分组，不提供写操作', () => {
  const onRefresh = vi.fn()
  render(<WorkbenchCalendarView state={{ kind: 'ready', model: buildWorkbenchCalendarViewModel(SNAPSHOT) }} onRefresh={onRefresh} />)

  expect(screen.getByText('共 3 条')).toBeTruthy()
  expect(screen.getByText('里程碑 1 条')).toBeTruthy()
  expect(screen.getByText('风险与任务 2 条')).toBeTruthy()
  expect(screen.getAllByText('来源：岗位工作台投影 A').length).toBeGreaterThan(0)
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '日期待确认' })).toBeTruthy()
  expect(screen.getByText('M1 样机验证')).toBeTruthy()
  expect(screen.getByText('详情：计划日期 · 2026-12-25 · 责任人 张工')).toBeTruthy()
  expect(screen.getByText('采购交付延期')).toBeTruthy()
  expect(screen.getByText('状态：open')).toBeTruthy()
  expect(screen.getAllByText('2026-12-22').length).toBeGreaterThan(0)
  expect(screen.getAllByText('日期待确认').length).toBeGreaterThan(0)
  expect(screen.getAllByText(/— — —/u).length).toBeGreaterThan(0)
  expect(screen.getByText(/办理请回到来源工作台，不在此写入/u)).toBeTruthy()

  expect(screen.queryByRole('button', { name: /保存|删除|新增/u })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '刷新' }))
  expect(onRefresh).toHaveBeenCalledTimes(1)
})

it('如实展示加载、未登录、读取失败状态，并支持重新读取', () => {
  const first = render(<WorkbenchCalendarView state={{ kind: 'loading' }} onRefresh={() => undefined} />)
  expect(screen.getByText('正在读取工作台日程……')).toBeTruthy()
  first.unmount()

  const login = render(<WorkbenchCalendarView state={{ kind: 'login-required' }} onRefresh={() => undefined} />)
  expect(screen.getByText('未登录或登录已失效，请先登录后再查看工作台日程。')).toBeTruthy()
  login.unmount()

  const onRefresh = vi.fn()
  render(<WorkbenchCalendarView state={{ kind: 'failure' }} onRefresh={onRefresh} />)
  expect(screen.getByText('工作台日程读取失败，请稍后刷新重试。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '重新读取' }))
  expect(onRefresh).toHaveBeenCalledTimes(1)
})

it('分区未就绪时展示明确提示，已就绪分区为空时展示真实空态且不伪造条目', () => {
  const partial = render(<WorkbenchCalendarView
    state={{ kind: 'ready', model: buildWorkbenchCalendarViewModel({ calendar: { state: 'denied' }, assistant: { state: 'ready', data: [] } }) }}
    onRefresh={() => undefined}
  />)
  expect(screen.getByText('当前账号无权读取里程碑，请联系管理员开通权限。')).toBeTruthy()
  expect(screen.getByText('当前已读取的投影未返回任何事项；未就绪来源见上方提示，不补造日程。')).toBeTruthy()
  expect(screen.getByText('共 0 条')).toBeTruthy()
  expect(screen.queryByText('里程碑 0 条')).toBeNull()
  partial.unmount()

  render(<WorkbenchCalendarView
    state={{ kind: 'ready', model: buildWorkbenchCalendarViewModel({ calendar: { state: 'ready', data: [] }, assistant: { state: 'ready', data: [] } }) }}
    onRefresh={() => undefined}
  />)
  expect(screen.getByText('宿主岗位工作台投影未返回里程碑或任务/风险截止事项；此处只展示投影实际返回的数据，不补造日程。')).toBeTruthy()
})
