// @vitest-environment jsdom
/** 项目工作台动线验证：快捷入口、个人事项下钻、分析关注项筛选、项目列表分页与业务化文案。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => {
      const React = await import('react')
      return {
        ProjectTemplateBrowser: () => React.createElement('div', { 'data-testid': 'template-browser' }, '项目文档模板'),
        RoleBusinessFlow: ({ role }: { readonly role: string }) => React.createElement('div', { 'data-testid': 'role-business-flow' }, role),
      }
    })(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { ProjectWorkbench } from '../src/client/modules/platform-home/ProjectWorkbench.tsx'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

const t = ((key: string, params?: Record<string, string>) => {
  const template = zh[key as keyof typeof zh] ?? key
  return params === undefined ? template : template.replace(/\{(\w+)\}/gu, (match: string, name: string) => params[name] ?? match)
}) as never

function seedSession(): void {
  localStorage.setItem('workbench-client-token', 'employee')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
}

const projects = [
  { code: 'A', name: '项目甲', stage: 'execution', status: 'active', riskLevel: 'high', progressPercent: 60, overdueMilestones: 1, nextMilestone: { name: '样件验证', planDate: '2026-12-20' } },
  { code: 'B', name: '项目乙', stage: 'design', status: 'active', riskLevel: 'medium' },
  { code: 'C', name: '项目丙', stage: 'closure', status: 'completed', riskLevel: 'low' },
]

const baseHome = {
  name: '',
  employee: { tenantId: '3', userId: 42 },
  rows: [],
  items: [],
  projects,
  metrics: {
    total: 3, active: 2, completed: 1, riskHigh: 1, riskMedium: 1,
    overdueMilestones: 1, overdueProjects: 1, nextNode: { name: '样件验证', planDate: '2026-12-20', project: '项目甲' },
  },
  my_task_stats: { total: 1, pending: 1 },
  my_tasks: [{ id: 1, name: '电机样机装配', code: 'T-1024', project_name: '项目甲', owner_name: '当前员工', plan_end: '2026-12-15', status: 'overdue' }],
  risks: [{ id: 2, title: '供应商交期风险', risk_code: 'R-018', project_name: '项目甲', handler_name: '当前员工', deadline: '2026-12-20', status: 'open' }],
  gates: [{ id: 3, gate_name: '样件评审门禁', project_name: '项目甲', plan_date: '2026-12-22', owner_name: '当前员工', status: 'pending' }],
  milestones: [{ id: 4, name: '样件验证', project_name: '项目丙', plan_date: '2026-12-20', owner_name: '当前员工', status: 'pending' }],
}

function mockFetch(payload: unknown = baseHome) {
  const fetcher = vi.fn(async (url: string) => {
    if (url.startsWith('/yuanshu-workbench/home')) return Response.json(payload)
    if (url.startsWith('/yuanshu-workbench/dicts/')) return Response.json({ code: 200, data: [] })
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

it('快捷办理与个人事项办理直接进入对应页签并带入项目上下文', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  expect(await screen.findByRole('heading', { name: '快捷办理' })).toBeTruthy()
  const nav = screen.getByRole('tablist', { name: '项目工作台导航' })
  fireEvent.click(screen.getByRole('button', { name: /我的风险/ }))
  expect(within(nav).getByRole('tab', { name: '风险与变更' }).getAttribute('aria-selected')).toBe('true')
  const riskTabs = screen.getByRole('tablist', { name: '风险与变更视图' })
  expect(within(riskTabs).getByRole('tab', { name: '项目风险' }).getAttribute('aria-selected')).toBe('true')

  fireEvent.click(within(nav).getByRole('tab', { name: '工作台' }))
  fireEvent.click(await screen.findByRole('button', { name: '前往项目任务办理' }))
  expect(within(nav).getByRole('tab', { name: '任务与执行' }).getAttribute('aria-selected')).toBe('true')
  const taskTabs = screen.getByRole('tablist', { name: '任务与执行视图' })
  expect(within(taskTabs).getByRole('tab', { name: '项目任务' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByLabelText<HTMLSelectElement>('选择项目').value).toBe('A')
})

it('个人里程碑办理进入项目总览并打开所选项目的里程碑页签', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: '前往项目里程碑办理' }))
  const nav = screen.getByRole('tablist', { name: '项目工作台导航' })
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')
  const details = await screen.findByRole('region', { name: '项目管理详情' })
  expect(within(details).getByRole('tab', { name: '项目里程碑' }).getAttribute('aria-selected')).toBe('true')
})

it('项目分析指标下钻项目列表筛选，项目总览支持筛选、搜索与清除', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const views = await screen.findByRole('tablist', { name: '项目工作台视图' })
  fireEvent.click(within(views).getByRole('tab', { name: '项目分析' }))
  fireEvent.click(await screen.findByRole('button', { name: /高风险项目/ }))
  const nav = screen.getByRole('tablist', { name: '项目工作台导航' })
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('button', { name: /高风险/ }).getAttribute('aria-pressed')).toBe('true')
  expect(await screen.findByRole('button', { name: /项目甲/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /项目乙/ })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: /全部项目/ }))
  expect(await screen.findByRole('button', { name: /项目乙/ })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('搜索项目'), { target: { value: '乙' } })
  await waitFor(() => { expect(screen.queryByRole('button', { name: /项目甲/ })).toBeNull() })
  expect(screen.getByRole('button', { name: /项目乙/ })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('搜索项目'), { target: { value: '不存在' } })
  expect(await screen.findByText('没有符合当前筛选条件的项目。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '清除筛选' }))
  expect(await screen.findByRole('button', { name: /项目甲/ })).toBeTruthy()
})

it('个人字段缺失时驾驶舱保留紧凑说明，项目总览与项目分析可从页签进入', async () => {
  seedSession()
  mockFetch({
    ...baseHome, items: undefined, my_tasks: undefined, my_task_stats: undefined, risks: undefined, gates: undefined, milestones: undefined,
  })
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  expect(await screen.findByText(/当前工作台未返回个人待办明细/)).toBeTruthy()
  expect(screen.queryByText('暂未提供')).toBeNull()
  const nav = screen.getByRole('tablist', { name: '项目工作台导航' })
  fireEvent.click(within(nav).getByRole('tab', { name: '项目总览' }))
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')

  fireEvent.click(within(nav).getByRole('tab', { name: '工作台' }))
  const views = await screen.findByRole('tablist', { name: '项目工作台视图' })
  fireEvent.click(within(views).getByRole('tab', { name: '项目分析' }))
  expect(within(views).getByRole('tab', { name: '项目分析' }).getAttribute('aria-selected')).toBe('true')
})

it('项目推进清单按关注优先级只展示前六个项目，并可进入项目总览查看全部', async () => {
  seedSession()
  const many = Array.from({ length: 8 }, (_, index) => ({
    code: `P${index + 1}`, name: `项目${index + 1}`, stage: 'execution', status: 'active',
    ...(index === 7 ? { riskLevel: 'high', overdueMilestones: 1 } : { riskLevel: 'low' }),
  }))
  mockFetch({
    ...baseHome, projects: many, metrics: { total: 8, active: 8 },
    my_tasks: undefined, my_task_stats: undefined, risks: undefined, gates: undefined, milestones: undefined,
  })
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const progress = await screen.findByRole('region', { name: '项目推进' })
  expect(within(progress).getAllByRole('button', { name: /^查看项目 项目\d+$/ }).length).toBe(6)
  expect(within(progress).getByRole('button', { name: '查看项目 项目8' })).toBeTruthy()
  expect(within(progress).queryByRole('button', { name: '查看项目 项目7' })).toBeNull()
  fireEvent.click(within(progress).getByRole('button', { name: '查看全部 8 个项目 →' }))
  const nav = screen.getByRole('tablist', { name: '项目工作台导航' })
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByRole('button', { name: /项目1/ })).toBeTruthy()
})

it('我的里程碑快捷入口进入项目总览里程碑，切换项目卡后保留里程碑页签', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: /我的里程碑/ }))
  const nav = screen.getByRole('tablist', { name: '项目工作台导航' })
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')
  const details = await screen.findByRole('region', { name: '项目管理详情' })
  expect(within(details).getByRole('tab', { name: '项目里程碑' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: /项目乙/ }))
  await waitFor(() => {
    expect(within(details).getByRole('tab', { name: '项目里程碑' }).getAttribute('aria-selected')).toBe('true')
  })
  expect(within(details).getByText('项目乙')).toBeTruthy()
})

it('项目总览搜索或筛选后自动选中匹配项目，无匹配结果时隐藏详情', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const nav = await screen.findByRole('tablist', { name: '项目工作台导航' })
  fireEvent.click(within(nav).getByRole('tab', { name: '项目总览' }))
  expect(await screen.findByRole('region', { name: '项目管理详情' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('搜索项目'), { target: { value: '乙' } })
  const details = await screen.findByRole('region', { name: '项目管理详情' })
  await waitFor(() => { expect(within(details).getByText('项目乙')).toBeTruthy() })
  fireEvent.change(screen.getByLabelText('搜索项目'), { target: { value: '不存在' } })
  expect(await screen.findByText('没有符合当前筛选条件的项目。')).toBeTruthy()
  expect(screen.queryByRole('region', { name: '项目管理详情' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '清除筛选' }))
  expect(await screen.findByRole('region', { name: '项目管理详情' })).toBeTruthy()
})

it('项目选择器支持按名称或编码查找并切换项目', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const nav = await screen.findByRole('tablist', { name: '项目工作台导航' })
  fireEvent.click(within(nav).getByRole('tab', { name: '任务与执行' }))
  const search = await screen.findByLabelText('查找项目')
  fireEvent.change(search, { target: { value: '乙' } })
  const select = screen.getByLabelText<HTMLSelectElement>('选择项目')
  expect(Array.from(select.options).map(option => option.value)).toEqual(['A', 'B'])
  expect(screen.getByText('匹配 1 个项目')).toBeTruthy()
  fireEvent.change(select, { target: { value: 'B' } })
  await waitFor(() => { expect(screen.getByLabelText<HTMLInputElement>('查找项目').value).toBe('') })
  expect(screen.getByLabelText<HTMLSelectElement>('选择项目').value).toBe('B')
  fireEvent.change(screen.getByLabelText('查找项目'), { target: { value: '不存在' } })
  expect(screen.getByText('没有匹配的项目')).toBeTruthy()
})

it('项目分析只展示分组指标与未开放指标，不重复项目进度与关注事项', async () => {
  seedSession()
  const many = Array.from({ length: 8 }, (_, index) => ({
    code: `P${index + 1}`, name: `项目${index + 1}`, stage: 'execution', status: 'active',
    ...(index === 7 ? { riskLevel: 'high' } : { riskLevel: 'low' }),
  }))
  mockFetch({ ...baseHome, projects: many, metrics: { total: 8, active: 8 } })
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const views = await screen.findByRole('tablist', { name: '项目工作台视图' })
  fireEvent.click(within(views).getByRole('tab', { name: '项目分析' }))
  expect(await screen.findByRole('region', { name: '项目分析指标 · 项目与进度' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '项目分析指标 · 风险与逾期' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '项目分析指标 · 资金与成本' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '暂未开放指标' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '项目进度一览' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目分析关注事项' })).toBeNull()
  expect(screen.queryByRole('button', { name: /^查看项目 / })).toBeNull()
})

it('项目列表超过一页时提供可点击页码与输入页码跳转', async () => {
  seedSession()
  const many = Array.from({ length: 12 }, (_, index) => ({
    code: `P${index + 1}`, name: `项目${index + 1}`, stage: 'execution', status: 'active', riskLevel: 'low',
  }))
  mockFetch({ ...baseHome, projects: many, metrics: { total: 12, active: 12 } })
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const nav = await screen.findByRole('tablist', { name: '项目工作台导航' })
  fireEvent.click(within(nav).getByRole('tab', { name: '项目总览' }))
  const pager = await screen.findByRole('navigation', { name: '项目列表分页' })
  expect(within(pager).getByText('第 1 / 2 页')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /项目11/ })).toBeNull()
  fireEvent.click(within(pager).getByRole('button', { name: '转到第 2 页' }))
  expect(await screen.findByRole('button', { name: /项目11/ })).toBeTruthy()
  expect(within(pager).getByText('第 2 / 2 页')).toBeTruthy()
  fireEvent.change(within(pager).getByLabelText('指定页'), { target: { value: '1' } })
  fireEvent.click(within(pager).getByRole('button', { name: '跳转' }))
  await waitFor(() => { expect(within(pager).getByText('第 1 / 2 页')).toBeTruthy() })
})

it('工作台各页签不出现研发内部用语，缺失数据保持占位与业务化来源', async () => {
  seedSession()
  mockFetch({
    ...baseHome, projects: [], metrics: undefined, my_tasks: [], my_task_stats: undefined,
    risks: [], gates: undefined, milestones: undefined,
  })
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const nav = await screen.findByRole('tablist', { name: '项目工作台导航' })
  for (const name of ['工作台', '项目总览', '任务与执行', '风险与变更', '交付与验收', '文档与流程', '设备工时']) {
    fireEvent.click(within(nav).getByRole('tab', { name }))
    expect(document.body.textContent).not.toMatch(/B 类|C 类|字段待定|待抓样|待接入|接口契约|字段契约|Schema/)
  }
})
