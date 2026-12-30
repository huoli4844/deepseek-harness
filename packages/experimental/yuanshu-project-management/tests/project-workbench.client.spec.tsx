// @vitest-environment jsdom
/** 项目工作台渲染冒烟：页签导航、真实指标与占位、个人字段边界、复用详情与受控文档读取。 */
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

const home = {
  name: '',
  employee: { tenantId: '3', userId: 42 },
  rows: [],
  items: [],
  projects: [
    { code: 'A', name: '项目甲', stage: 'execution', status: 'active', riskLevel: 'high', progressPercent: 60, overdueMilestones: 1, nextMilestone: { name: '样件验证', planDate: '2026-12-20' } },
    { code: 'B', name: '项目乙', stage: 'design', status: 'active' },
  ],
  metrics: {
    total: 2, active: 2, completed: 0, riskHigh: 1, riskMedium: 0, avgProgress: 50, milestoneDone: 1, milestoneTotal: 2,
    overdueMilestones: 1, overdueProjects: 1, contractTotal: 1200, budgetTotal: 1000, actualTotal: 400, laborHours: 10, laborCost: 200,
    nextNode: { name: '样件验证', planDate: '2026-12-20', project: '项目甲' },
  },
}

function mockFetch(options?: { readonly personal?: boolean }) {
  const fetcher = vi.fn(async (url: string) => {
    if (url.startsWith('/yuanshu-workbench/home')) {
      return Response.json(options?.personal === true ? {
        ...home,
        my_tasks: [{ id: 1, name: '电机样机装配', code: 'T-1024', project_name: 'PRJ-2026-007', owner_name: '当前员工', plan_end: '2026-12-15', status: 'overdue' }],
        my_task_stats: { total: 3, pending: 1, completed: 1 },
      } : home)
    }
    if (url.includes('/projects/A/milestones')) {
      return Response.json({ code: 200, data: { items: [{ name: 'M1 样件验证', plan_date: '2026-12-20', status: 'pending' }], total: 1 } })
    }
    if (url.includes('/projects/A/gates')) {
      return Response.json({ code: 200, data: { items: [{ gate_name: 'G-03 样件评审门禁', plan_date: '2026-12-22', status: 'pending' }], total: 1 } })
    }
    if (url.startsWith('/yuanshu-doclib/controlled-documents')) {
      return Response.json({ code: 200, data: { items: [{ id: 7, code: 'CD-2026-001', name: '项目管理程序文件' }], total: 1 } })
    }
    if (url.includes('/dicts/')) return Response.json({ code: 200, data: [] })
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

it('渲染七个一级页签，驾驶舱展示项目推进与缺失说明，项目分析展示真实指标与助手入口', async () => {
  seedSession()
  mockFetch()
  const ask = vi.fn()
  render(<ProjectWorkbench t={t} onAskAssistant={ask} />)
  const nav = await screen.findByRole('tablist', { name: '项目工作台导航' })
  expect(within(nav).getAllByRole('tab').map(item => item.textContent)).toEqual([
    '工作台', '项目总览', '任务与执行', '风险与变更', '交付与验收', '文档与流程', '设备工时',
  ])
  expect(within(nav).queryByRole('tab', { name: '业务流程' })).toBeNull()
  expect(await screen.findByRole('heading', { name: '项目驾驶舱' })).toBeDefined()
  const kpis = screen.getByRole('region', { name: '项目关键指标' })
  expect(within(kpis).getByText('在管项目')).toBeDefined()
  expect(within(kpis).getAllByText('2 个').length).toBeGreaterThan(0)
  expect(screen.getByRole('region', { name: '项目推进' })).toBeDefined()
  expect(screen.getByText('当前没有分配给你的任务。')).toBeDefined()
  expect(screen.getByText('当前没有分配给你的风险。')).toBeDefined()
  expect(screen.queryByText('当前岗位投影未返回个人任务、风险、门禁或里程碑字段')).toBeNull()
  fireEvent.click(await screen.findByRole('tab', { name: '项目分析' }))
  expect(await screen.findByText('在管项目')).toBeDefined()
  expect(screen.getAllByText('2 个').length).toBeGreaterThan(0)
  expect(screen.getByText('1 / 2 项')).toBeDefined()
  expect(screen.getByText('项目健康度/毛利')).toBeDefined()
  expect(screen.getAllByText(/暂未开放/).length).toBeGreaterThan(0)
  expect(screen.queryByRole('region', { name: '项目进度一览' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目分析关注事项' })).toBeNull()
  expect(document.body.textContent).not.toMatch(/B 类|C 类|字段待定|待抓样|待接入|接口契约|字段契约|Schema/)
  fireEvent.click(screen.getByText('项目助手', { selector: 'summary' }))
  fireEvent.click(screen.getByRole('button', { name: '解读当前项目分析指标' }))
  expect(ask).toHaveBeenCalledWith(expect.stringContaining('在管项目：2 个'))
  expect(ask).toHaveBeenCalledWith(expect.stringContaining('解读当前项目分析指标'))
})

it('工作台二级页签提供业务流程视图并加载研发流程图谱', async () => {
  seedSession()
  mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const views = await screen.findByRole('tablist', { name: '项目工作台视图' })
  expect(within(views).getAllByRole('tab').map(item => item.textContent)).toEqual(['项目驾驶舱', '项目分析', '业务流程'])
  fireEvent.click(within(views).getByRole('tab', { name: '业务流程' }))
  expect((await screen.findByTestId('role-business-flow')).textContent).toBe('engineering')
})

it('我的事项只使用返回的个人字段，并带入当前事项向项目助手提问', async () => {
  seedSession()
  mockFetch({ personal: true })
  const ask = vi.fn()
  render(<ProjectWorkbench t={t} onAskAssistant={ask} />)
  expect(await screen.findByRole('heading', { name: '项目驾驶舱' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '我的事项' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '我的任务 · 1' })).toBeTruthy()
  const search = screen.getByLabelText('搜索我的个人事项')
  fireEvent.change(search, { target: { value: '不存在' } })
  expect(screen.queryByRole('button', { name: /T-1024 · 电机样机装配/ })).toBeNull()
  expect(screen.getByText('没有匹配当前搜索的任务。')).toBeTruthy()
  fireEvent.change(search, { target: { value: 'T-1024' } })
  const row = await screen.findByRole('button', { name: /T-1024 · 电机样机装配/ })
  expect(screen.queryByText('当前岗位投影未返回个人任务、风险、门禁或里程碑字段')).toBeNull()
  expect(screen.getByText('合计')).toBeDefined()
  fireEvent.click(row)
  expect(screen.getByText('已带入当前个人事项')).toBeDefined()
  fireEvent.click(screen.getByText('项目助手', { selector: 'summary' }))
  fireEvent.click(screen.getByRole('button', { name: '汇总当前项目/任务风险' }))
  expect(ask).toHaveBeenCalledWith(expect.stringContaining('任务：T-1024 · 电机样机装配'))
})

it('项目总览、任务门禁、工程变更边界、受控文档与 SOP 页签复用真实读取', async () => {
  seedSession()
  const fetcher = mockFetch()
  render(<ProjectWorkbench t={t} onAskAssistant={vi.fn()} />)
  const nav = await screen.findByRole('tablist', { name: '项目工作台导航' })
  fireEvent.click(within(nav).getByRole('tab', { name: '项目总览' }))
  expect(await screen.findByRole('button', { name: /项目甲/ })).toBeDefined()
  const details = await screen.findByRole('region', { name: '项目管理详情' })
  expect(within(details).getAllByRole('tab').map(item => item.textContent)).toEqual([
    '项目概览', '项目里程碑', '成本核算', '项目采购', '关系维护',
  ])
  fireEvent.click(within(details).getByRole('tab', { name: '项目里程碑' }))
  expect(await screen.findByText('M1 样件验证')).toBeDefined()
  await waitFor(() => { expect(fetcher.mock.calls.map(call => call[0])).toContain('/yuanshu-workbench/projects/A/milestones') })

  fireEvent.click(within(nav).getByRole('tab', { name: '任务与执行' }))
  fireEvent.click(screen.getByRole('tab', { name: '项目门禁' }))
  expect(await screen.findByText('G-03 样件评审门禁')).toBeDefined()

  fireEvent.click(within(nav).getByRole('tab', { name: '风险与变更' }))
  fireEvent.click(screen.getByRole('tab', { name: '工程变更' }))
  const engineering = screen.getByRole('region', { name: '工程变更' })
  expect(within(engineering).getByText('工程变更记录暂未开放线上查看')).toBeDefined()
  expect(engineering.textContent).not.toMatch(/契约|字段待定|B 类/)
  expect(screen.queryByText('ECR-2026-007')).toBeNull()

  fireEvent.click(within(nav).getByRole('tab', { name: '文档与流程' }))
  expect(await screen.findByTestId('template-browser')).toBeDefined()
  fireEvent.click(screen.getByRole('tab', { name: '受控文档' }))
  expect(await screen.findByText('项目管理程序文件')).toBeDefined()
  expect(screen.getByText('CD-2026-001')).toBeDefined()
  fireEvent.change(screen.getByLabelText('受控文档关键字'), { target: { value: '程序' } })
  fireEvent.click(screen.getByRole('button', { name: '查询' }))
  await waitFor(() => {
    expect(fetcher.mock.calls.some(call => call[0].includes('keyword=%E7%A8%8B%E5%BA%8F'))).toBe(true)
  })
  fireEvent.click(screen.getByRole('tab', { name: 'SOP 与流程' }))
  const sop = screen.getByRole('region', { name: '项目管理标准流程 SOP' })
  expect(sop).toBeDefined()
  expect(within(sop).getByRole('tab', { name: /需求分析/ })).toBeDefined()
  expect(within(sop).getByRole('tab', { name: /复盘沉淀/ })).toBeDefined()
  expect(within(sop).getByText('责任角色')).toBeDefined()

  fireEvent.click(within(nav).getByRole('tab', { name: '设备工时' }))
  const equipment = await screen.findByRole('region', { name: '设备工时' })
  expect(await within(equipment).findByText('当前项目暂无设备工时记录。')).toBeDefined()
  await waitFor(() => {
    expect(fetcher.mock.calls.map(call => call[0])).toContain('/yuanshu-workbench/projects/A/equipment-hours')
  })
  expect(equipment.textContent).not.toContain('设备工时数据暂未开放')
  expect(equipment.textContent).not.toMatch(/契约|字段待定|B 类|projects\//)
})
