// @vitest-environment jsdom
/** 绩效/薪酬业务域周期选择、风险卡下钻与跨页签状态保持回归。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  decisions: vi.fn(),
  counts: vi.fn(),
  schema: vi.fn(),
  page: vi.fn(),
  roleStats: vi.fn(),
}))

vi.mock('../src/client/modules/human-center/lifecycle-source.ts', () => ({ fetchHrLifecycleOverview: mocks.overview }))
vi.mock('../src/client/modules/human-center/records-source.ts', () => ({
  fetchHumanRecordCounts: mocks.counts,
  humanRecordFailureCounts: () => [],
}))
vi.mock('../src/client/modules/human-center/decision-source.ts', () => ({ loadHumanDecisions: mocks.decisions }))
vi.mock('../src/client/modules/human-center/role-stats-source.ts', () => ({ fetchHumanRoleStats: mocks.roleStats }))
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
  metrics: { 'probation-overdue': 1, 'contract-due-60': 1, 'probation-due-month': 1, 'changes-month': 1, 'departures-month': 1 },
  lifecycle: { tenure: [{ status: 'under-1', count: 7 }], events: [] },
}

const counts = [
  { resource: 'performance-results', total: 5, state: 'ready' },
  { resource: 'training-records', total: 4, state: 'ready' },
  { resource: 'payroll-runs', total: 2, state: 'ready' },
]

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>,
  fields: readonly { name: string; title: string; enum?: Readonly<Record<string, string>> }[] = []) {
  return { title, status_field: statusField, status_labels: statusLabels, field_defs: fields }
}

const schemaMap = {
  'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中', CLOSED: '已关闭' }, [
    { name: 'cycle_no', title: '周期编号' },
  ]),
  'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿', CONFIRMED: '已确认' }),
  'performance-appeals': schemaOf('绩效申诉', 'status', { SUBMITTED: '已提交' }),
  'improvement-plans': schemaOf('改进计划', 'status', { ACTIVE: '进行中' }),
  'payroll-runs': schemaOf('工资批次', 'status', { PENDING_CONFIRM: '待确认', CONFIRMED: '已确认' }, [
    { name: 'variance_review_status', title: '差异复核状态', enum: { PENDING: '待复核' } },
  ]),
  'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿', LOCKED: '已锁定' }),
  'payroll-variance-tasks': schemaOf('工资差异处理', 'status', { pending: '待处理' }, [
    { name: 'title', title: '任务标题' },
  ]),
}

function mockRows(rows: Readonly<Record<string, readonly Record<string, unknown>[]>>): void {
  mocks.page.mockImplementation(async (resource: string) => {
    const items = rows[resource] ?? []
    return { items, total: items.length }
  })
}

beforeEach(() => {
  mocks.overview.mockResolvedValue(overview)
  mocks.counts.mockResolvedValue(counts)
  mocks.schema.mockResolvedValue(schemaMap)
  mocks.page.mockResolvedValue({ items: [], total: 0 })
  mocks.roleStats.mockResolvedValue({ roles: [], totalMembers: 0, assignedMembers: 0, activeMembers: 0 })
  mocks.decisions.mockImplementation(async (_signal: AbortSignal, publish: (value: unknown) => void) => {
    const snapshot = {
      people: { state: 'ready', data: [] }, runs: { state: 'ready', data: [] },
      payroll: { state: 'ready', data: [] }, projects: { state: 'ready', data: [] },
      updated: '2026-12-11T00:00:00Z',
    }
    publish(snapshot)
    return snapshot
  })
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

it('绩效周期切换影响总览，风险卡下钻带筛选并可跳转台账', async () => {
  mockRows({
    'performance-cycles': [
      { id: 11, period: '2026-11', cycle_no: 'PC-11', status: 'CLOSED' },
      { id: 12, period: '2026-12', cycle_no: 'PC-12', status: 'OPEN' },
    ],
    'performance-results': [
      { id: 1, cycle_id: 12, employee_id: 8, status: 'DRAFT', coefficient: null, spread_warning: true,
        _reference_labels: { employee_id: '张三' } },
      { id: 2, cycle_id: 12, employee_id: 9, status: 'CONFIRMED', coefficient: 1.2, veto_flag: true,
        _reference_labels: { employee_id: '李四' } },
      { id: 3, cycle_id: 11, employee_id: 10, status: 'CONFIRMED', coefficient: 1.0,
        _reference_labels: { employee_id: '王五' } },
    ],
    'performance-appeals': [{ id: 1, status: 'SUBMITTED', decision: '', decided_at: null }],
    'improvement-plans': [{ id: 1, status: 'ACTIVE', acknowledged_at: null, evaluated_at: null }],
  })
  render(<HumanCenter />)
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
  fireEvent.click(screen.getByRole('tab', { name: '绩效与培养' }))
  const metrics = await screen.findByRole('region', { name: '绩效运行关键指标' })
  const select = screen.getByRole('combobox', { name: '选择绩效周期' })
  await waitFor(() => { expect(within(select).getAllByRole('option')).toHaveLength(2) })
  expect([...select.querySelectorAll('option')].map(option => option.textContent)).toEqual(['2026-12 · PC-12', '2026-11 · PC-11'])
  expect((select as HTMLSelectElement).value).toBe('12')
  expect(within(metrics).getByText('当前周期').nextSibling?.textContent).toBe('2026-12')
  expect(within(metrics).getByText('绩效结果').nextSibling?.textContent).toBe('2')
  fireEvent.change(select, { target: { value: '11' } })
  expect(within(metrics).getByText('当前周期').nextSibling?.textContent).toBe('2026-11')
  expect(within(metrics).getByText('绩效结果').nextSibling?.textContent).toBe('1')
  fireEvent.change(select, { target: { value: '12' } })
  fireEvent.click(within(screen.getByRole('region', { name: '绩效待处理与风险' })).getByRole('button', { name: /缺绩效系数/u }))
  const sections = within(screen.getByRole('tablist', { name: '绩效与培养页面分区' }))
  expect(sections.getByRole('tab', { name: '办理视图' }).getAttribute('aria-selected')).toBe('true')
  expect(within(screen.getByRole('tablist', { name: '绩效与培养办理视图' }))
    .getByRole('tab', { name: '绩效结果确认' }).getAttribute('aria-selected')).toBe('true')
  const search = await screen.findByRole('search', { name: '绩效结果确认筛选' })
  await waitFor(() => { expect(search.textContent).toContain('筛选后 1 条 / 共 2 条') })
  expect(search.textContent).toContain('风险：缺绩效系数')
  expect(screen.getByText('张三')).toBeTruthy()
  expect(screen.queryByText('李四')).toBeNull()
  fireEvent.click(within(search).getByRole('button', { name: '清除风险筛选' }))
  await waitFor(() => { expect(search.textContent).toContain('筛选后 2 条 / 共 2 条') })
  expect(screen.getByText('李四')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '工作台' }))
  fireEvent.click(screen.getByRole('tab', { name: '绩效与培养' }))
  await screen.findByRole('tablist', { name: '绩效与培养办理视图' })
  await waitFor(() => {
    const periodSelect = screen.getByRole('combobox', { name: '选择绩效周期' }) as HTMLSelectElement
    expect(periodSelect.value).toBe('12')
  })
  const returnedSections = within(screen.getByRole('tablist', { name: '绩效与培养页面分区' }))
  expect(returnedSections.getByRole('tab', { name: '办理视图' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(returnedSections.getByRole('tab', { name: '阶段总览' }))
  await screen.findByRole('region', { name: '绩效待处理与风险' })
  fireEvent.click(within(screen.getByRole('region', { name: '绩效待处理与风险' })).getByRole('button', { name: /申诉待处理/u }))
  const ledger = await screen.findByRole('tablist', { name: '绩效与培养单据台账' })
  expect(within(ledger).getByRole('tab', { name: '绩效申诉' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(within(screen.getByRole('tablist', { name: '绩效与培养页面分区' })).getByRole('tab', { name: '阶段总览' }))
  await screen.findByRole('region', { name: '绩效待处理与风险' })
  fireEvent.click(within(screen.getByRole('region', { name: '绩效待处理与风险' })).getByRole('button', { name: /改进计划待处理/u }))
  const nextLedger = await screen.findByRole('tablist', { name: '绩效与培养单据台账' })
  expect(within(nextLedger).getByRole('tab', { name: '改进计划' }).getAttribute('aria-selected')).toBe('true')
})

it('薪酬周期切换影响总览与办理视图，风险卡下钻带风险筛选', async () => {
  mockRows({
    'payroll-runs': [
      { id: 1, period: '2026-11', run_no: 'PAY-11', status: 'CONFIRMED' },
      { id: 2, period: '2026-12', run_no: 'PAY-12', status: 'PENDING_CONFIRM', variance_review_status: 'PENDING' },
    ],
    'payroll-items': [
      { id: 11, run_id: 2, employee_id: 8, coefficient: null, gross_cents: 100000, variance_cents: 0, status: 'DRAFT',
        _reference_labels: { employee_id: '张三' } },
      { id: 12, run_id: 2, employee_id: 9, coefficient: 1.2, gross_cents: null, variance_cents: 500, status: 'DRAFT',
        _reference_labels: { employee_id: '李四' } },
      { id: 13, run_id: 1, employee_id: 10, coefficient: 1.0, gross_cents: 200000, variance_cents: 0, status: 'LOCKED',
        _reference_labels: { employee_id: '王五' } },
    ],
    'payroll-variance-tasks': [
      { id: 3, payroll_item_id: 12, title: '核对差额', owner_user_id: 2, deadline: '2026-12-25T10:00:00Z',
        status: 'pending', _reference_labels: { owner_user_id: '王主管' } },
    ],
  })
  render(<HumanCenter />)
  await waitFor(() => { expect(mocks.overview).toHaveBeenCalled() })
  fireEvent.click(screen.getByRole('tab', { name: '薪酬核算' }))
  const metrics = await screen.findByRole('region', { name: '薪酬运行关键指标' })
  const select = screen.getByRole('combobox', { name: '选择薪酬周期' })
  await waitFor(() => { expect(within(select).getAllByRole('option')).toHaveLength(2) })
  expect([...select.querySelectorAll('option')].map(option => option.textContent)).toEqual(['2026-12', '2026-11'])
  expect((select as HTMLSelectElement).value).toBe('2026-12')
  expect(within(metrics).getByText('当前批次').nextSibling?.textContent).toBe('2026-12')
  expect(within(metrics).getByText('计薪人数').nextSibling?.textContent).toBe('2')
  fireEvent.change(select, { target: { value: '2026-11' } })
  expect(within(metrics).getByText('当前批次').nextSibling?.textContent).toBe('2026-11')
  expect(within(metrics).getByText('计薪人数').nextSibling?.textContent).toBe('1')
  fireEvent.change(select, { target: { value: '2026-12' } })
  fireEvent.click(within(screen.getByRole('region', { name: '薪酬待处理与风险' })).getByRole('button', { name: /差异任务待处理/u }))
  const sections = within(screen.getByRole('tablist', { name: '薪酬核算页面分区' }))
  expect(sections.getByRole('tab', { name: '办理视图' }).getAttribute('aria-selected')).toBe('true')
  expect(within(screen.getByRole('tablist', { name: '薪酬核算办理视图' }))
    .getByRole('tab', { name: '发薪前校验' }).getAttribute('aria-selected')).toBe('true')
  const search = await screen.findByRole('search', { name: '发薪前校验筛选' })
  await waitFor(() => { expect(search.textContent).toContain('阻断 0 条 · 待处理任务 1 条') })
  expect(search.textContent).toContain('风险：待处理差异任务')
  expect(within(screen.getByRole('region', { name: '工资差异处理任务' })).getByText('核对差额')).toBeTruthy()
  fireEvent.click(sections.getByRole('tab', { name: '阶段总览' }))
  await screen.findByRole('region', { name: '薪酬待处理与风险' })
  fireEvent.click(within(screen.getByRole('region', { name: '薪酬待处理与风险' })).getByRole('button', { name: /缺绩效系数/u }))
  const nextSearch = await screen.findByRole('search', { name: '发薪前校验筛选' })
  await waitFor(() => { expect(nextSearch.textContent).toContain('阻断 1 条 · 待处理任务 0 条') })
  expect(nextSearch.textContent).toContain('风险：缺绩效系数')
  const blockers = screen.getByRole('region', { name: '发薪前阻断项' })
  expect(within(blockers).getByText('张三')).toBeTruthy()
  expect(within(blockers).queryByText('李四')).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '工作台' }))
  fireEvent.click(screen.getByRole('tab', { name: '薪酬核算' }))
  await screen.findByRole('tablist', { name: '薪酬核算办理视图' })
  await waitFor(() => {
    const periodSelect = screen.getByRole('combobox', { name: '选择薪酬周期' }) as HTMLSelectElement
    expect(periodSelect.value).toBe('2026-12')
  })
  expect(within(screen.getByRole('tablist', { name: '薪酬核算页面分区' }))
    .getByRole('tab', { name: '办理视图' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.change(screen.getByRole('combobox', { name: '选择薪酬周期' }), { target: { value: '2026-11' } })
  await waitFor(() => {
    expect(screen.getByRole('search', { name: '发薪前校验筛选' }).textContent).toContain('阻断 0 条 · 待处理任务 0 条')
  })
  expect(screen.getByText('当前批次未发现缺系数、缺应发金额或非零差额明细。')).toBeTruthy()
})
