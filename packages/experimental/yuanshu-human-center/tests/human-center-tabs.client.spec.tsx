// @vitest-environment jsdom
/** 人力工作台页签结构测试：验证首页分段子视图、B/C 类占位、生命周期页签与人员投入与负荷视图。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  decisions: vi.fn(),
  counts: vi.fn(),
  schema: vi.fn(),
  page: vi.fn(),
  roleStats: vi.fn(),
  org: vi.fn(),
}))

vi.mock('../src/client/modules/human-center/lifecycle-source.ts', () => ({ fetchHrLifecycleOverview: mocks.overview }))
vi.mock('../src/client/modules/human-center/records-source.ts', () => ({
  fetchHumanRecordCounts: mocks.counts,
  humanRecordFailureCounts: () => [],
}))
vi.mock('../src/client/modules/human-center/decision-source.ts', () => ({ loadHumanDecisions: mocks.decisions }))
vi.mock('../src/client/modules/human-center/role-stats-source.ts', () => ({ fetchHumanRoleStats: mocks.roleStats }))
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({
      createAccessRead: () => async () => ({ state: 'ready', userId: 12, permissions: null }),
      accessAllows: () => false,
    }))(),
    (async () => ({
      ChartView: ({ spec }: { readonly spec: { readonly title: string } }) => <div role="img" aria-label={spec.title} />,
    }))(),
    (async () => ({
      RoleBusinessFlow: ({ role }: { readonly role: string }) => <div data-testid="role-business-flow">{role}</div>,
    }))(),
  ])
  return Object.assign({}, actual, ...partial) as typeof actual
})
vi.mock('../src/client/modules/human-center/hr-org-source.ts', () => ({ fetchHrOrgSnapshot: mocks.org }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => ({
  fetchHrSchema: mocks.schema,
  fetchHrRecordPage: mocks.page,
}))
vi.mock('../src/client/modules/human-center/HrBusinessFlowGraph.tsx', () => ({
  HrBusinessFlowGraph: () => <div role="dialog" aria-label="人力业务图谱" />,
}))

import { HumanCenter } from '../src/client/modules/human-center/HumanCenter.tsx'

const overview = {
  stages: [{ status: 'PROBATION', count: 7 }, { status: 'REGULAR', count: 33 }],
  metrics: { 'probation-overdue': 3, 'contract-due-60': 2, 'probation-due-month': 1, 'changes-month': 1, 'departures-month': 1 },
  lifecycle: {
    tenure: [{ status: 'under-1', count: 7 }],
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

const orgSnapshot = {
  organization: {
    state: 'ready',
    data: {
      departments: [
        {
          id: 1, name: '技术中心', code: 'D-TECH', parentId: 0, leader: '孙宇', status: 1,
          totalMembers: 1, children: [{
            id: 2, name: '研发一组', code: 'D-RD1', parentId: 1, leader: '罗建', status: 1,
            totalMembers: 0, children: [],
          }],
        },
        { id: 3, name: '产品部', code: 'D-PROD', parentId: 0, leader: '吴倩', status: 1, totalMembers: 0, children: [] },
      ],
      members: [
        { id: 101, username: 'sunyu', nickname: '孙宇', avatarUrl: undefined, email: '', phone: '',
          tenantUsername: '', createdAt: '2024-01-02 10:00:00', updatedAt: '', departmentId: 1,
          status: 1, roles: ['管理层'], roleIds: [1] },
        { id: 102, username: 'luojian', nickname: '', avatarUrl: undefined, email: '', phone: '',
          tenantUsername: '', createdAt: '2025-03-04 10:00:00', updatedAt: '', departmentId: 2,
          status: 1, roles: ['研发'], roleIds: [2] },
      ],
      unassignedCount: 1,
      stats: { active: 2, inactive: 0, roles: [{ name: '研发', count: 2 }], monthly: [], tenure: [] },
    },
  },
  positions: {
    state: 'ready',
    data: [
      { id: '1', name: '研发工程师', code: 'P-RD', description: '负责研发', sequence: '1' },
      { id: '2', name: '测试工程师', code: 'P-QA', description: '', sequence: '2' },
    ],
  },
  jobGrades: {
    state: 'ready',
    data: [
      { id: '1', name: 'P5', code: 'G5', description: '骨干', rankOrder: 1 },
      { id: '2', name: 'P6', code: 'G6', description: '', rankOrder: 2 },
    ],
  },
}

beforeEach(() => {
  mocks.overview.mockResolvedValue(overview)
  mocks.counts.mockResolvedValue(counts)
  mocks.schema.mockResolvedValue({})
  mocks.page.mockResolvedValue({ items: [], total: 0 })
  mocks.org.mockResolvedValue(orgSnapshot)
  mocks.roleStats.mockResolvedValue({
    roles: [{ name: '管理层', count: 22 }, { name: '研发工程', count: 16 }, { name: '采购/供应链', count: 7 }],
    totalMembers: 46, assignedMembers: 42, activeMembers: 46,
  })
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

it('顶部页签按原型顺序排列，工作台默认展示我的工作台与人力分析分段', async () => {
  render(<HumanCenter />)
  const tabs = within(screen.getByRole('tablist', { name: '人力工作台信息范围' }))
  expect(tabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    '工作台', '组织与编制', '招聘与配置', '员工全生命周期', '绩效与培养', '薪酬核算', '离职与交接', '人员投入与负荷',
  ])
  const homeTabs = within(screen.getByRole('tablist', { name: '工作台视图' }))
  expect(homeTabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['我的工作台', '人力分析', '业务流程'])
  expect(homeTabs.getByRole('tab', { name: '我的工作台' }).getAttribute('aria-selected')).toBe('true')
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
})

it('人力工作台提供业务流程视图并加载人力流程图谱', async () => {
  render(<HumanCenter />)
  fireEvent.click(screen.getByRole('tab', { name: '业务流程' }))
  expect((await screen.findByTestId('role-business-flow')).textContent).toBe('hr')
})

it('我的工作台展示真实指标、异常池、节点日历与合并后的快捷入口', async () => {
  render(<HumanCenter />)
  const kpi = screen.getByRole('region', { name: '人力关键指标' })
  expect(within(kpi).getByText('全部在职')).toBeTruthy()
  await waitFor(() => { expect(within(kpi).getByText('40')).toBeTruthy() })
  expect(screen.queryByRole('img', { name: '在职人员结构' })).toBeNull()
  expect(screen.queryByRole('img', { name: '近期人员变更趋势' })).toBeNull()
  expect(screen.queryByRole('img', { name: '人力业务单据分布' })).toBeNull()
  const exceptionPool = screen.getByRole('region', { name: '异常池' })
  expect(within(exceptionPool).getByText(/非个人待办/u)).toBeTruthy()
  expect(within(exceptionPool).getByText('3 人')).toBeTruthy()
  expect(within(exceptionPool).getByText('2 份')).toBeTruthy()
  expect(within(exceptionPool).getAllByText('需跟进').length).toBeGreaterThan(0)
  expect(screen.getByRole('region', { name: '节点日历' })).toBeTruthy()
  const quickLinks = screen.getByRole('region', { name: '快捷入口' })
  expect(within(quickLinks).getByRole('button', { name: /员工 360/u })).toBeTruthy()
  expect(within(quickLinks).getByText('单据台账')).toBeTruthy()
  expect(within(quickLinks).getByText('4 条')).toBeTruthy()
  expect(screen.queryByRole('region', { name: '资源入口' })).toBeNull()
  fireEvent.click(within(exceptionPool).getByRole('button', { name: '查看试用期评估逾期' }))
  expect(screen.getByRole('tab', { name: '员工全生命周期' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('tab', { name: '明细' }).getAttribute('aria-selected')).toBe('true')
  await waitFor(() => { expect(mocks.page).toHaveBeenCalledWith('probation-reviews', expect.anything(), expect.anything()) })
})

it('业务域页面把概览、办理视图与明细合并为一排页签', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(screen.getByText('3 人')).toBeTruthy() })
  fireEvent.click(screen.getByRole('tab', { name: '员工全生命周期' }))
  const sections = within(screen.getByRole('tablist', { name: '员工全生命周期页面分区' }))
  expect(sections.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    '概览', '员工 360', '入职办理清单', '合同到期跟踪', '员工变动对照', '试用期届满日历', '明细',
  ])
  expect(sections.getByRole('tab', { name: '概览' }).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByRole('region', { name: '员工待办清单' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '员工生命周期阶段' })).toBeTruthy()
  fireEvent.click(sections.getByRole('tab', { name: '员工 360' }))
  expect(sections.getByRole('tab', { name: '员工 360' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('region', { name: '员工 360' })).toBeTruthy()
  fireEvent.click(sections.getByRole('tab', { name: '入职办理清单' }))
  expect(sections.getByRole('tab', { name: '入职办理清单' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('region', { name: '入职办理齐备度' })).toBeTruthy()
  fireEvent.click(sections.getByRole('tab', { name: '明细' }))
  const resourceTabs = within(screen.getByRole('tablist', { name: '员工全生命周期单据台账' }))
  expect(resourceTabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    '员工主档', '劳动合同', '试用评估', '员工变动',
  ])
  expect(screen.getByRole('button', { name: /更多单据（12）/u })).toBeTruthy()
  await waitFor(() => { expect(mocks.page).toHaveBeenCalledWith('members', expect.anything(), expect.anything()) })
})

it('组织与编制业务域展示只读总览、组织树、岗位与职级，并在台账统一岗位薪酬带宽', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
  fireEvent.click(screen.getByRole('tab', { name: '组织与编制' }))
  expect(await screen.findByRole('region', { name: '组织与编制关键指标' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '部门概览' })).toBeNull()
  expect(screen.getByText('部门数').nextSibling?.textContent).toBe('3')
  expect(screen.getByText('标准岗位').nextSibling?.textContent).toBe('2')
  expect(screen.getByText('职级数').nextSibling?.textContent).toBe('2')
  const planning = screen.getByRole('region', { name: '编制与组织规划' })
  expect(within(planning).getByText('核定编制')).toBeTruthy()
  expect(within(planning).getAllByText('— — —')).toHaveLength(3)
  expect(within(planning).getAllByText('C · 待接入')).toHaveLength(3)
  const health = screen.getByRole('region', { name: '组织结构健康度' })
  expect(within(health).getByText('组织层级')).toBeTruthy()
  expect(within(health).getByText('2 层')).toBeTruthy()
  expect(within(health).getByText('最大一级部门')).toBeTruthy()
  const focus = screen.getByRole('region', { name: '组织与编制关注' })
  expect(within(focus).getByText('未分配部门')).toBeTruthy()
  expect(within(focus).getByText('岗位职责说明待补充')).toBeTruthy()
  expect(within(focus).getByText('职级说明待补充')).toBeTruthy()
  const sections = within(screen.getByRole('tablist', { name: '组织与编制页面分区' }))
  expect(sections.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    '概览', '组织树', '岗位与职级', '引用对账', '明细',
  ])
  fireEvent.click(within(focus).getAllByRole('button', { name: '查看岗位与职级' })[0] as HTMLElement)
  expect(sections.getByRole('tab', { name: '岗位与职级' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('region', { name: '标准岗位目录' })).toBeTruthy()
  fireEvent.click(sections.getByRole('tab', { name: '组织树' }))
  expect(screen.getByRole('region', { name: '部门层级' })).toBeTruthy()
  expect(screen.getAllByText('技术中心').length).toBeGreaterThan(0)
  expect(screen.getByRole('complementary', { name: '部门详情' })).toBeTruthy()
  fireEvent.click(sections.getByRole('tab', { name: '岗位与职级' }))
  expect(screen.getByRole('region', { name: '标准岗位目录' })).toBeTruthy()
  expect(screen.getByRole('list', { name: '标准岗位列表' })).toBeTruthy()
  expect(screen.getByText(/共 2 个 · 有职责说明 1 个/u)).toBeTruthy()
  expect(screen.getByRole('button', { name: '新建岗位' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '职级目录' })).toBeNull()
  fireEvent.click(sections.getByRole('tab', { name: '明细' }))
  const resourceTabs = within(screen.getByRole('tablist', { name: '组织与编制单据台账' }))
  expect(resourceTabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['岗位薪酬带宽'])
  await waitFor(() => { expect(mocks.page).toHaveBeenCalledWith('salary-bands', expect.anything(), expect.anything()) })
})

it('绩效与培养、薪酬核算阶段总览改为运行总览并支持刷新', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
  fireEvent.click(screen.getByRole('tab', { name: '绩效与培养' }))
  expect(await screen.findByRole('region', { name: '绩效运行关键指标' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '考核周期进度' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '绩效待处理与风险' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '绩效口径与待接入' })).toBeTruthy()
  const perfSections = within(screen.getByRole('tablist', { name: '绩效与培养页面分区' }))
  expect(perfSections.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    '概览', '双维评分与调用关系', '月度目标与评分维度', '绩效结果确认', '改进任务与补救补发', '关键岗位继任看板', '明细',
  ])
  fireEvent.click(perfSections.getByRole('tab', { name: '双维评分与调用关系' }))
  expect(perfSections.getByRole('tab', { name: '双维评分与调用关系' }).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByRole('region', { name: '双维评分与调用关系' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '薪酬核算' }))
  expect(await screen.findByRole('region', { name: '薪酬运行关键指标' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '发薪前核对清单' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '薪酬待处理与风险' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '薪酬口径与待接入' })).toBeTruthy()
  const payrollSections = within(screen.getByRole('tablist', { name: '薪酬核算页面分区' }))
  expect(payrollSections.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    '概览', '工资表明细', '发薪前校验', '薪酬科目明细', '明细',
  ])
  fireEvent.click(payrollSections.getByRole('tab', { name: '薪酬科目明细' }))
  expect(payrollSections.getByRole('tab', { name: '薪酬科目明细' }).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByRole('region', { name: '薪酬科目明细' })).toBeTruthy()
})

it('绩效台账按分组导航，切换一级页签后保留办理视图、台账资源与滚动位置', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
  const workspace = screen.getByRole('tabpanel', { name: '工作台' })
  workspace.scrollTop = 180
  fireEvent.click(screen.getByRole('tab', { name: '绩效与培养' }))
  expect(await screen.findByRole('region', { name: '绩效运行关键指标' })).toBeTruthy()
  const views = within(screen.getByRole('tablist', { name: '绩效与培养页面分区' }))
  fireEvent.click(views.getByRole('tab', { name: '月度目标与评分维度' }))
  expect(views.getByRole('tab', { name: '月度目标与评分维度' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByRole('tab', { name: '工作台' }))
  expect(screen.getByRole('tabpanel', { name: '工作台' }).scrollTop).toBe(180)
  fireEvent.click(screen.getByRole('tab', { name: '绩效与培养' }))
  const returnedSections = within(await screen.findByRole('tablist', { name: '绩效与培养页面分区' }))
  expect(returnedSections.getByRole('tab', { name: '月度目标与评分维度' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(returnedSections.getByRole('tab', { name: '明细' }))
  const groups = within(screen.getByRole('tablist', { name: '绩效与培养单据分组' }))
  expect(groups.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['目标与评分', '结果与申诉', '改进与补救', '培养与继任'])
  expect(groups.getByRole('tab', { name: '结果与申诉' }).getAttribute('aria-selected')).toBe('true')
  const ledger = within(screen.getByRole('tablist', { name: '绩效与培养单据台账' }))
  expect(ledger.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['绩效结果', '绩效申诉'])
  fireEvent.click(groups.getByRole('tab', { name: '培养与继任' }))
  await waitFor(() => { expect(mocks.page).toHaveBeenCalledWith('training-courses', expect.anything(), expect.anything()) })
  const nextLedger = within(screen.getByRole('tablist', { name: '绩效与培养单据台账' }))
  expect(nextLedger.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
    '课程', '培训记录', '关键岗位继任计划',
  ])
  expect(screen.getByRole('button', { name: /更多单据（/u })).toBeTruthy()
  expect(nextLedger.getByRole('tab', { name: '课程' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByRole('tab', { name: '工作台' }))
  fireEvent.click(screen.getByRole('tab', { name: '绩效与培养' }))
  expect(await screen.findByRole('tablist', { name: '绩效与培养单据分组' })).toBeTruthy()
  expect(within(screen.getByRole('tablist', { name: '绩效与培养单据分组' }))
    .getByRole('tab', { name: '培养与继任' }).getAttribute('aria-selected')).toBe('true')
  expect(within(screen.getByRole('tablist', { name: '绩效与培养单据台账' }))
    .getByRole('tab', { name: '课程' }).getAttribute('aria-selected')).toBe('true')
})

it('人力分析只展示独立分析内容，不重复运营总览的指标与图表', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(screen.getByText('3 人')).toBeTruthy() })
  fireEvent.click(screen.getByRole('tab', { name: '人力分析' }))
  const pending = screen.getByRole('region', { name: '待接入分析指标' })
  expect(within(pending).getByText('招聘周期')).toBeTruthy()
  expect(within(pending).getByText('人力成本')).toBeTruthy()
  expect(within(pending).getByText('离职率')).toBeTruthy()
  expect(within(pending).getAllByText('C · 待接入')).toHaveLength(3)
  expect(within(pending).getAllByText('— — —')).toHaveLength(3)
  expect(screen.queryByText('全部在职')).toBeNull()
  expect(screen.queryByText('人员与用工概览')).toBeNull()
  expect(screen.queryByText('人力业务单据概览')).toBeNull()
  expect(screen.getByRole('img', { name: '在职人员结构' })).toBeTruthy()
  expect(screen.getByRole('img', { name: '司龄分布' })).toBeTruthy()
  expect(screen.queryByRole('img', { name: '近期人员变更趋势' })).toBeNull()
  expect(screen.queryByRole('img', { name: '人力业务单据分布' })).toBeNull()
  expect(screen.queryByRole('region', { name: '关键岗位人员核对' })).toBeNull()
  const roles = await screen.findByRole('region', { name: '人员角色统计' })
  expect(within(roles).getByText('全公司账号生效角色分布 · 一人可拥有多个角色')).toBeTruthy()
  expect(within(roles).getByText('成员总数').nextSibling?.textContent).toBe('46')
  expect(within(roles).getByText('已分配角色').nextSibling?.textContent).toBe('42')
  expect(within(roles).getByText('管理层')).toBeTruthy()
  expect(within(roles).getByText('22 人')).toBeTruthy()
  expect(within(roles).getByText('47.8%')).toBeTruthy()
  expect(within(roles).getByText('研发工程')).toBeTruthy()
  expect(within(roles).getByText('采购/供应链')).toBeTruthy()
})

it('员工全生命周期阶段总览承载阶段工作台、业务图谱入口与对象助手接线', async () => {
  const onAskAssistant = vi.fn()
  render(<HumanCenter onAskAssistant={onAskAssistant} />)
  await waitFor(() => { expect(screen.getByText('3 人')).toBeTruthy() })
  fireEvent.click(screen.getByRole('tab', { name: '员工全生命周期' }))
  expect(screen.getByRole('region', { name: '员工生命周期阶段' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '员工 #1024' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '生成试用期评估跟进摘要' }))
  expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('员工 #1024'))
  const flowButtons = screen.getAllByRole('button', { name: '业务图谱' })
  expect(flowButtons.length).toBeGreaterThan(0)
  fireEvent.click(flowButtons[0] as HTMLElement)
  expect(await screen.findByRole('dialog', { name: '人力业务图谱' })).toBeTruthy()
})

it('离职与交接概览按离职工作台组织，展示关键指标与待办队列', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
  fireEvent.click(screen.getByRole('tab', { name: '离职与交接' }))
  expect(await screen.findByRole('region', { name: '离职交接关键指标' })).toBeTruthy()
  expect(await screen.findByRole('region', { name: '离职单待办' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '交接任务待办' })).toBeTruthy()
})

it('人员投入与负荷视图按人员负荷组织，暂不展示项目投入分布与图表，设备工时已移至项目工作台', async () => {
  render(<HumanCenter />)
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
  fireEvent.click(screen.getByRole('tab', { name: '人员投入与负荷' }))
  expect(screen.getByRole('region', { name: '人员投入与负荷概览' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '人员投入与负荷明细' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '项目投入分布' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目人员投入核对' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目人力投入与计价成本' })).toBeNull()
  expect(screen.queryByRole('region', { name: '设备工时' })).toBeNull()
  expect(screen.queryByRole('tablist', { name: '项目投入视图' })).toBeNull()
})
