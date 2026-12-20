// @vitest-environment jsdom
/** 人力工作台页签结构测试：验证首页分段子视图、B/C 类占位、生命周期页签与项目投入子视图。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  decisions: vi.fn(),
  counts: vi.fn(),
  schema: vi.fn(),
  page: vi.fn(),
}))

vi.mock('../src/client/modules/human-center/lifecycle-source.ts', () => ({ fetchHrLifecycleOverview: mocks.overview }))
vi.mock('../src/client/modules/human-center/records-source.ts', () => ({
  fetchHumanRecordCounts: mocks.counts,
  humanRecordFailureCounts: () => [],
}))
vi.mock('../src/client/modules/human-center/decision-source.ts', () => ({ loadHumanDecisions: mocks.decisions }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => ({
  fetchHrSchema: mocks.schema,
  fetchHrRecordPage: mocks.page,
}))
vi.mock('../src/client/modules/human-center/HrBusinessFlowGraph.tsx', () => ({
  HrBusinessFlowGraph: () => <div role="dialog" aria-label="人力业务图谱" />,
}))
vi.mock('../src/client/charts/ChartView.tsx', () => ({
  ChartView: ({ spec }: { readonly spec: { readonly title: string } }) => <div role="img" aria-label={spec.title} />,
}))
vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({
  RoleBusinessFlow: ({ role }: { readonly role: string }) => <div data-testid="role-business-flow">{role}</div>,
}))

import { HumanCenter } from '../src/client/modules/human-center/HumanCenter.tsx'

const overview = {
  stages: [{ status: 'PROBATION', count: 7 }, { status: 'REGULAR', count: 33 }],
  metrics: { 'probation-overdue': 3, 'contract-due-60': 2, 'probation-due-month': 1, 'changes-month': 1, 'departures-month': 1 },
  lifecycle: {
    tenure: [],
    events: [{ id: 1, employee_id: 1024, status: 'PROBATION', event_date: '2026-12-15T10:00:00Z' }],
  },
}

const counts = [
  { resource: 'candidates', total: 4, state: 'ready' },
  { resource: 'offers', total: 2, state: 'ready' },
  { resource: 'onboarding-tasks', total: 3, state: 'ready' },
  { resource: 'contracts', total: 2, state: 'ready' },
  { resource: 'performance-results', total: 5, state: 'ready' },
  { resource: 'training-records', total: 1, state: 'ready' },
  { resource: 'payroll-runs', total: 2, state: 'ready' },
  { resource: 'offboardings', total: 1, state: 'ready' },
]

beforeEach(() => {
  mocks.overview.mockResolvedValue(overview)
  mocks.counts.mockResolvedValue(counts)
  mocks.schema.mockResolvedValue({})
  mocks.page.mockResolvedValue({ items: [], total: 0 })
  mocks.decisions.mockImplementation(async (_signal: AbortSignal, publish: (value: unknown) => void) => {
    const snapshot = {
      people: { state: 'ready', data: [] },
      runs: { state: 'ready', data: [] },
      payroll: { state: 'ready', data: [] },
      projects: { state: 'ready', data: [] },
      updated: '2026-12-11T00:00:00Z',
    }
    publish(snapshot)
    return snapshot
  })
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

it('顶部页签按原型顺序排列，工作台默认展示运营总览与人力分析分段', async () => {
  render(<HumanCenter />)
  const tabs = within(screen.getByRole('tablist', { name: '人力工作台信息范围' }))
  expect(tabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    '工作台', '员工与生命周期', '招聘与入职', '员工与合同', '绩效与培养', '薪酬核算', '离职交接', '项目投入',
  ])
  const homeTabs = within(screen.getByRole('tablist', { name: '工作台视图' }))
  expect(homeTabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['运营总览', '人力分析', '业务流程'])
  expect(homeTabs.getByRole('tab', { name: '运营总览' }).getAttribute('aria-selected')).toBe('true')
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
})

it('人力工作台提供业务流程视图并加载人力流程图谱', async () => {
  render(<HumanCenter />)
  fireEvent.click(screen.getByRole('tab', { name: '业务流程' }))
  expect((await screen.findByTestId('role-business-flow')).textContent).toBe('hr')
})

it('运营总览展示真实指标、图表、岗位公共关注与资源入口，个人待办收进 B 类提示', async () => {
  render(<HumanCenter />)
  const kpi = screen.getByRole('region', { name: '人力关键指标' })
  expect(within(kpi).getByText('全部在职')).toBeTruthy()
  await waitFor(() => { expect(within(kpi).getByText('40')).toBeTruthy() })
  expect(screen.getByRole('img', { name: '在职人员结构' })).toBeTruthy()
  expect(screen.getByRole('img', { name: '近期人员变更趋势' })).toBeTruthy()
  expect(screen.getByRole('img', { name: '人力业务单据分布' })).toBeTruthy()
  const publicFocus = screen.getByRole('region', { name: '岗位公共关注' })
  expect(within(publicFocus).getByText(/非个人待办/u)).toBeTruthy()
  expect(within(publicFocus).getByText('3 人')).toBeTruthy()
  expect(within(publicFocus).getByText('2 份')).toBeTruthy()
  expect(within(publicFocus).getByText('B · 字段待确认')).toBeTruthy()
  const resources = screen.getByRole('region', { name: '资源入口' })
  expect(within(resources).getByText('4 条')).toBeTruthy()
  fireEvent.click(within(publicFocus).getByRole('button', { name: /试用期评估逾期/u }))
  expect(screen.getByRole('tab', { name: '员工与合同' }).getAttribute('aria-selected')).toBe('true')
})

it('员工与合同资源组只保留四类资源并展示生命周期确认的合同到期指标', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(screen.getByText('3 人')).toBeTruthy() })
  fireEvent.click(screen.getByRole('tab', { name: '员工与合同' }))
  const resourceTabs = within(await screen.findByRole('tablist', { name: '人力单据类型' }))
  expect(resourceTabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['劳动合同', '试用评估', '员工变动', '岗位薪酬带宽'])
  const notice = screen.getByRole('region', { name: '合同到期风险提示' })
  expect(within(notice).getByText('2 份')).toBeTruthy()
  expect(within(notice).getByText(/不按单条记录推算到期日|来自员工生命周期概览/u)).toBeTruthy()
  await waitFor(() => { expect(mocks.page).toHaveBeenCalledWith('contracts', expect.anything(), expect.anything()) })
})

it('人力分析复用已有口径并对缺正式口径指标展示 C 类待接入占位', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(screen.getByText('3 人')).toBeTruthy() })
  fireEvent.click(screen.getByRole('tab', { name: '人力分析' }))
  const pending = screen.getByRole('region', { name: '待接入分析指标' })
  expect(within(pending).getByText('招聘周期')).toBeTruthy()
  expect(within(pending).getByText('人力成本')).toBeTruthy()
  expect(within(pending).getByText('离职率')).toBeTruthy()
  expect(within(pending).getAllByText('C · 待接入')).toHaveLength(3)
  expect(within(pending).getAllByText('— — —')).toHaveLength(3)
  expect(screen.getByText('全部在职')).toBeTruthy()
  expect(screen.getAllByText('40').length).toBeGreaterThan(0)
  expect(screen.getByRole('img', { name: '在职人员结构' })).toBeTruthy()
})

it('生命周期页签承载阶段工作台、业务图谱入口与对象助手接线', async () => {
  const onAskAssistant = vi.fn()
  render(<HumanCenter onAskAssistant={onAskAssistant} />)
  await waitFor(() => { expect(screen.getByText('3 人')).toBeTruthy() })
  fireEvent.click(screen.getByRole('tab', { name: '员工与生命周期' }))
  expect(screen.getByRole('region', { name: '员工生命周期阶段' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '员工 #1024' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '生成试用期评估跟进摘要' }))
  expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('员工 #1024'))
  const flowButtons = screen.getAllByRole('button', { name: '业务图谱' })
  expect(flowButtons.length).toBeGreaterThan(0)
  fireEvent.click(flowButtons[0] as HTMLElement)
  expect(await screen.findByRole('dialog', { name: '人力业务图谱' })).toBeTruthy()
})

it('项目投入提供工时与人员分配及设备工时分段，设备工时只展示 B 类字段待确认', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
  fireEvent.click(screen.getByRole('tab', { name: '项目投入' }))
  const projectTabs = within(screen.getByRole('tablist', { name: '项目投入视图' }))
  expect(projectTabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['工时与人员分配', '设备工时'])
  expect(screen.getByRole('region', { name: '项目人员投入核对' })).toBeTruthy()
  fireEvent.click(projectTabs.getByRole('tab', { name: '设备工时' }))
  const equipment = screen.getByRole('region', { name: '设备工时' })
  expect(within(equipment).getByText('B · 字段待确认')).toBeTruthy()
  expect(within(equipment).getByText(/宿主代理尚未开放该路径的安全读取/u)).toBeTruthy()
  expect(within(equipment).getByText('— — —')).toBeTruthy()
  expect(screen.queryByRole('region', { name: '项目人员投入核对' })).toBeNull()
})
