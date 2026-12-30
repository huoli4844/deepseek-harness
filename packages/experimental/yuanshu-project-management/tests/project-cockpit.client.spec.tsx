// @vitest-environment jsdom
/** 项目驾驶舱动线：核心指标、项目推进、近期关键节点、快捷办理与下钻行为，不重复态势摘要与关注事项。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const React = await import('react')
  return Object.assign({}, actual, {
    ProjectTemplateBrowser: () => React.createElement('div', { 'data-testid': 'template-browser' }, '项目文档模板'),
    RoleBusinessFlow: ({ role }: { readonly role: string }) => React.createElement('div', { 'data-testid': 'role-business-flow' }, role),
  })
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

const cockpitHome = {
  name: '',
  employee: { tenantId: '3', userId: 42 },
  rows: [],
  items: undefined,
  projects: [
    {
      code: 'A', name: '项目甲', stage: 'execution', status: 'active', riskLevel: 'high', progressPercent: 60,
      managerName: '张工', endDate: '2026-12-31', overdueMilestones: 1,
      nextMilestone: { name: '样件验证', planDate: '2026-12-20' },
    },
    {
      code: 'B', name: '项目乙', stage: 'design', status: 'active', riskLevel: 'medium', progressPercent: 30,
      managerName: '李工', overdueMilestones: 0,
      nextMilestone: { name: '试产评审', planDate: '2026-12-10' },
    },
  ],
  metrics: {
    total: 2, active: 2, riskHigh: 1, riskMedium: 1, avgProgress: 45,
    milestoneDone: 1, milestoneTotal: 2, overdueMilestones: 1, overdueProjects: 1,
    contractTotal: 1200, budgetTotal: 1000, actualTotal: 400, laborHours: 10, laborCost: 200,
    nextNode: { name: '试产评审', planDate: '2026-12-10', project: '项目乙' },
  },
}

function mockFetch(payload: unknown = cockpitHome) {
  const fetcher = vi.fn(async (url: string) => {
    if (url.startsWith('/yuanshu-workbench/home')) return Response.json(payload)
    if (url.includes('/projects/A/milestones')) {
      return Response.json({ code: 200, data: { items: [{ name: 'M1 样件验证', plan_date: '2026-12-20', status: 'pending' }], total: 1 } })
    }
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

it('驾驶舱展示四项核心指标、推进清单、近期节点与快捷办理，不重复摘要与关注事项', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  expect(await screen.findByRole('heading', { name: '项目驾驶舱' })).toBeTruthy()
  expect(screen.getByText('聚焦项目推进、近期关键节点与每日办理')).toBeTruthy()
  expect(screen.queryByText(/共 2 个在管项目/)).toBeNull()

  const kpis = screen.getByRole('region', { name: '项目关键指标' })
  expect(within(kpis).getByText('在管项目')).toBeTruthy()
  expect(within(kpis).getByText('进行中项目')).toBeTruthy()
  expect(within(kpis).getByText('高风险项目')).toBeTruthy()
  expect(within(kpis).getByText('逾期里程碑')).toBeTruthy()
  expect(within(kpis).queryByText('平均进度')).toBeNull()
  expect(within(kpis).getAllByText('2 个').length).toBeGreaterThan(0)
  expect(within(kpis).getByRole('button', { name: /高风险项目/ })).toBeTruthy()

  const board = screen.getByRole('region', { name: '项目推进' })
  const rows = within(board).getAllByRole('button', { name: /^查看项目 / })
  expect(rows.map(row => row.getAttribute('aria-label'))).toEqual(['查看项目 项目甲', '查看项目 项目乙'])
  expect(within(board).getByText(/项目经理 张工/)).toBeTruthy()
  expect(within(board).getByText('样件验证 · 2026-12-20')).toBeTruthy()
  expect(within(board).getByText('逾期 1 项')).toBeTruthy()

  const nodes = screen.getByRole('region', { name: '近期关键节点' })
  const nodeButtons = within(nodes).getAllByRole('button', { name: /的里程碑/ })
  expect(nodeButtons.map(button => button.getAttribute('aria-label'))).toEqual([
    '查看项目 项目乙 的里程碑 试产评审',
    '查看项目 项目甲 的里程碑 样件验证',
  ])
  expect(screen.queryByRole('region', { name: '需要关注' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目资金与成本' })).toBeNull()
  expect(screen.getByRole('heading', { name: '快捷办理' })).toBeTruthy()
})

it('项目行、关键节点与指标下钻项目总览并带入筛选、项目与里程碑上下文', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const board = await screen.findByRole('region', { name: '项目推进' })
  fireEvent.click(within(board).getByRole('button', { name: '查看项目 项目甲' }))
  const nav = screen.getByRole('tablist', { name: '项目工作台导航' })
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')
  const details = await screen.findByRole('region', { name: '项目管理详情' })
  expect(within(details).getByText('项目甲')).toBeTruthy()

  fireEvent.click(within(nav).getByRole('tab', { name: '工作台' }))
  const nodes = await screen.findByRole('region', { name: '近期关键节点' })
  fireEvent.click(within(nodes).getByRole('button', { name: '查看项目 项目乙 的里程碑 试产评审' }))
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')
  const milestoneDetails = await screen.findByRole('region', { name: '项目管理详情' })
  await waitFor(() => {
    expect(within(milestoneDetails).getByRole('tab', { name: '项目里程碑' }).getAttribute('aria-selected')).toBe('true')
  })

  fireEvent.click(within(nav).getByRole('tab', { name: '工作台' }))
  const kpis = await screen.findByRole('region', { name: '项目关键指标' })
  fireEvent.click(within(kpis).getByRole('button', { name: /高风险项目/ }))
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('button', { name: /高风险/ }).getAttribute('aria-pressed')).toBe('true')
  expect(await screen.findByRole('button', { name: /项目甲/ })).toBeTruthy()
})

it('缺失下一节点、逾期与成本时保持占位，并可从关键节点入口进入项目总览里程碑', async () => {
  seedSession()
  mockFetch({
    ...cockpitHome,
    projects: [
      { code: 'A', name: '项目甲', stage: 'initiation', status: 'active', riskLevel: 'low', progressPercent: 0 },
      { code: 'B', name: '项目乙', stage: 'initiation', status: 'active', riskLevel: 'unknown' },
    ],
    metrics: { total: 2, active: 2 },
  })
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const nodes = await screen.findByRole('region', { name: '近期关键节点' })
  expect(within(nodes).getByText(/项目卡暂未提供下一节点计划/)).toBeTruthy()
  expect(within(nodes).getAllByText(/明细暂未提供/).length).toBeGreaterThan(0)
  fireEvent.click(within(nodes).getByRole('button', { name: '前往项目总览查看里程碑 →' }))
  const nav = screen.getByRole('tablist', { name: '项目工作台导航' })
  expect(within(nav).getByRole('tab', { name: '项目总览' }).getAttribute('aria-selected')).toBe('true')
  const details = await screen.findByRole('region', { name: '项目管理详情' })
  expect(within(details).getByRole('tab', { name: '项目里程碑' }).getAttribute('aria-selected')).toBe('true')

  fireEvent.click(within(nav).getByRole('tab', { name: '工作台' }))
  const board = await screen.findByRole('region', { name: '项目推进' })
  expect(within(board).getByText(/项目卡暂未提供下一节点、逾期里程碑明细/)).toBeTruthy()
  expect(screen.getAllByText('— — —').length).toBeGreaterThan(0)
  expect(document.body.textContent).not.toMatch(/B 类|C 类|字段待定|待抓样|待接入|接口契约|字段契约|Schema/)
})
