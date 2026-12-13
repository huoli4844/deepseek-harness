// @vitest-environment jsdom
/** 线上工作台首页投影的渲染冒烟：项目管理分区按「一项目一卡片」展示，其余分区保持纵向列表。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { PlatformHome } from '../src/client/modules/platform-home/PlatformHome.tsx'
import { zh } from '../src/client/core/locales/locales.ts'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

/** 中文文案 seat：支持 {name} 插值，与真实 t 行为一致。 */
const t = ((key: string, params?: Record<string, string>) => {
  const template = zh[key as keyof typeof zh] ?? key
  return params === undefined ? template : template.replace(/\{(\w+)\}/gu, (match: string, name: string) => params[name] ?? match)
}) as never

/** 组件要求已登录才发起读取；统一预置本地令牌与租户。 */
function seedSession(): void {
  localStorage.setItem('workbench-client-token', 'employee')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
}

/** 组装宿主 /yuanshu-workbench/home 的就绪响应。 */
function readyHome(rows: readonly { title: string; detail: string }[]): Response {
  return Response.json({
    name: '采购工作台',
    employee: { tenantId: '3', userId: 42 },
    rows,
    items: [],
  })
}

it('项目管理分区把每个项目渲染成独立卡片，不再使用圆点列表', async () => {
  seedSession()
  vi.stubGlobal('fetch', vi.fn(async () => readyHome([
    { title: '2026年第三批 90D 制动系统交付', detail: 'active' },
    { title: '【DEMO】压力测试装置全业务闭环', detail: 'completed' },
  ])))
  render(<PlatformHome t={t} onAnalyze={() => {}} section="project-operations" />)
  const cards = await screen.findAllByRole('list', { name: zh['project.operations.portfolio'] })
  expect(cards).toHaveLength(1)
  expect(screen.getByText('2026年第三批 90D 制动系统交付').closest('li')).not.toBeNull()
  expect(screen.getByText('【DEMO】压力测试装置全业务闭环').closest('li')).not.toBeNull()
})

it('其余分区仍使用原有的标题加详情列表结构', async () => {
  seedSession()
  vi.stubGlobal('fetch', vi.fn(async () => readyHome([{ title: '指标名', detail: '数值' }])))
  const { container } = render(<PlatformHome t={t} onAnalyze={() => {}} section="dashboard" />)
  await screen.findByText('指标名')
  // 其余分区不套项目卡片网格，详情保留为段落文本。
  expect(container.querySelector('[class*="homeProjectCard"]')).toBeNull()
  expect(screen.getByText('数值').tagName).toBe('P')
})

/** 项目详情资源按编码返回，用不同数据验证不会串项目。 */
function projectResponse(url: string): Response {
  const code = url.includes('/B/') ? 'B' : 'A'
  if (url.endsWith('/budgets')) return Response.json({ data: {
    summary: { budget_total: code === 'A' ? 1000 : 2000, actual_total: code === 'A' ? 400 : 1600 },
    items: [{ category_name: code === 'A' ? '材料甲' : '材料乙', budget_amount: 300 }],
  } })
  if (url.endsWith('/purchase-orders')) return Response.json({ data: { items: [{ code: `${code}-PO`, supplier_name: `${code}供应商` }], total: 1 } })
  if (url.endsWith('/milestones')) return Response.json({ data: { items: [{ name: `${code}验收`, plan_date: '2026-12-01', status: 'pending' }], total: 1 } })
  if (url.endsWith('/stakeholders')) return Response.json({ data: { items: [{ name: `${code}负责人`, role: '决策人' }], total: 1 } })
  if (url.endsWith('/documents')) return Response.json({ data: { items: [{ name: `${code}报告`, document_type: 'report' }], total: 1 } })
  return Response.json({ data: { items: [], total: 0 } })
}

it('切换项目卡后，五个详情页只显示当前项目的数据', async () => {
  seedSession()
  vi.stubGlobal('fetch', vi.fn(async (input: string) => input.startsWith('/yuanshu-workbench/home')
    ? Response.json({ name: '', employee: { tenantId: '3', userId: 42 }, rows: [], items: [], projects: [
      { code: 'A', name: '项目甲', stage: 'execution', status: 'active', contractAmount: 1200, budgetTotal: 1000, actualTotal: 400 },
      { code: 'B', name: '项目乙', stage: 'acceptance', status: 'active', contractAmount: 2600, budgetTotal: 2000, actualTotal: 1600 },
    ] }) : projectResponse(input)))
  render(<PlatformHome t={t} onAnalyze={() => {}} section="project-operations" />)
  const first = await screen.findByRole('button', { name: /项目甲/ })
  const second = screen.getByRole('button', { name: /项目乙/ })
  const sop = screen.getByRole('region', { name: '项目管理标准流程 SOP' })
  expect(within(sop).getByRole('tab', { name: /方案设计/ }).getAttribute('data-completed')).toBe('true')
  expect(within(sop).getByRole('tab', { name: /采购备料/ }).getAttribute('data-completed')).toBe('false')
  const details = screen.getByRole('region', { name: '项目详情' })
  await within(details).findByText('材料甲')
  fireEvent.click(within(details).getByRole('tab', { name: '项目采购' }))
  expect(await within(details).findByText('A-PO')).toBeDefined()
  fireEvent.click(within(details).getByRole('tab', { name: '进度 SOP' }))
  expect((await within(details).findAllByText('A验收')).length).toBeGreaterThan(0)
  fireEvent.click(within(details).getByRole('tab', { name: '关系维护' }))
  expect(await within(details).findByText('A负责人')).toBeDefined()
  fireEvent.click(within(details).getByRole('tab', { name: '文档生成' }))
  expect(await within(details).findByText('A报告')).toBeDefined()
  fireEvent.click(second)
  await waitFor(() => { expect(within(details).getByText('B报告')).toBeDefined() })
  expect(within(sop).getByRole('tab', { name: /交付/ }).getAttribute('data-completed')).toBe('true')
  expect(within(sop).getByRole('tab', { name: /验收/ }).getAttribute('data-completed')).toBe('false')
  fireEvent.click(within(sop).getByRole('tab', { name: /方案设计/ }))
  expect(within(sop).getByRole('tab', { name: /方案设计/ }).getAttribute('aria-selected')).toBe('true')
  expect(within(sop).getByRole('tab', { name: /方案设计/ }).getAttribute('class')).toContain('completedSelected')
  expect(within(details).queryByText('A报告')).toBeNull()
  fireEvent.click(within(details).getByRole('tab', { name: '成本核算' }))
  expect(await within(details).findByText('材料乙')).toBeDefined()
  expect(first.getAttribute('aria-pressed')).toBe('false')
})

it('项目详情在字段缺失时显示占位，自动生成能力显示待接入', async () => {
  seedSession()
  vi.stubGlobal('fetch', vi.fn(async (input: string) => input.startsWith('/yuanshu-workbench/home')
    ? Response.json({ name: '', employee: { tenantId: '3', userId: 42 }, rows: [], items: [], projects: [
      { code: 'A', name: '项目甲', stage: 'execution', status: 'active' },
    ] }) : Response.json({ data: { items: [], total: 0 } })))
  render(<PlatformHome t={t} onAnalyze={() => {}} section="project-operations" />)
  const details = await screen.findByRole('region', { name: '项目详情' })
  await within(details).findByText('预算成本')
  expect(within(details).getAllByText('— — —').length).toBeGreaterThan(0)
  fireEvent.click(within(details).getByRole('tab', { name: '文档生成' }))
  expect(await within(details).findByText('此页面尚未接入模板选择与文件生成流程')).toBeDefined()
  expect(within(details).getByText('项目服务暂无文档或报告记录；历史阶段档案尚未接入此页')).toBeDefined()
  expect(within(details).getAllByRole('button', { name: '自动生成' })).toHaveLength(6)
  expect(within(details).getAllByRole('button', { name: '自动生成' }).every(button => button.hasAttribute('disabled'))).toBe(true)
})
