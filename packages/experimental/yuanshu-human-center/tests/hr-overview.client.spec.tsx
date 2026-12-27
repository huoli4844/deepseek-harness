// @vitest-environment jsdom
/** 绩效与薪酬运行总览渲染回归：加载成功、权限受限与待接入占位按真实字段展示。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDomainNavigationProvider } from '../src/client/modules/human-center/hr-domain-navigation.tsx'
import { HrPerformanceOverview } from '../src/client/modules/human-center/HrPerformanceOverview.tsx'
import { HrPayrollOverview } from '../src/client/modules/human-center/HrPayrollOverview.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchHrRecordPage: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>,
  fields: readonly { name: string; title: string; enumLabels?: Readonly<Record<string, string>> }[] = []): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: fields.map(field => ({ ...field, type: 'string', widget: 'input', enumLabels: field.enumLabels ?? {} })),
  }
}

function mockRows(rows: Readonly<Record<string, readonly Record<string, unknown>[]>>): void {
  source.fetchHrRecordPage.mockImplementation(async (resource: string) => {
    const items = rows[resource] ?? []
    return { items, total: items.length }
  })
}

afterEach(() => { cleanup(); source.fetchHrRecordPage.mockReset() })

it('绩效运行总览展示周期节点、指标、风险与口径待接入', async () => {
  mockRows({
    'performance-cycles': [{
      id: 2, period: '2026-12', cycle_no: 'PC-2', status: 'OPEN',
      target_due_date: '2026-12-05', scoring_start_date: '2026-12-06', scoring_end_date: '2026-12-10',
      calibration_end_date: '2026-12-12', feedback_end_date: '2026-12-15',
      caller_score_weight_bps: 6000, manager_score_weight_bps: 4000,
    }],
    'performance-results': [
      { id: 1, cycle_id: 2, status: 'DRAFT', coefficient: null, spread_warning: true },
    ],
    'performance-appeals': [{ id: 1, decision: '', decided_at: null }],
    'improvement-plans': [{ id: 1, acknowledged_at: null, evaluated_at: null }],
  })
  const schemaMap = {
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
    'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿' }),
    'performance-appeals': schemaOf('绩效申诉', 'status', {}),
    'improvement-plans': schemaOf('改进计划', 'status', {}),
  }
  render(<HrPerformanceOverview schemaMap={schemaMap}
    counts={[{ resource: 'training-records', total: 4, state: 'ready' }]} today="2026-12-08" />)
  expect(await screen.findByText('PC-2 · 2026-12')).toBeTruthy()
  const metrics = screen.getByRole('region', { name: '绩效运行关键指标' })
  expect(within(metrics).getByText('绩效结果').nextSibling?.textContent).toBe('1')
  expect(within(metrics).getByText('培训记录').nextSibling?.textContent).toBe('4')
  const stages = screen.getByRole('region', { name: '考核周期进度' })
  expect(within(stages).getByText('目标确认')).toBeTruthy()
  expect(within(stages).getByText('已过 3 天')).toBeTruthy()
  expect(within(stages).getByText('剩余 2 天')).toBeTruthy()
  const risks = screen.getByRole('region', { name: '绩效待处理与风险' })
  expect(within(risks).getByText('未确认结果')).toBeTruthy()
  expect(within(risks).getByText('缺绩效系数')).toBeTruthy()
  expect(within(risks).getByText('申诉待处理')).toBeTruthy()
  expect(within(risks).getByText('改进计划待处理')).toBeTruthy()
  const rules = screen.getByRole('region', { name: '绩效口径与待接入' })
  expect(within(rules).getByText(/评分权重：调用人 60% · 直接上级 40%/u)).toBeTruthy()
  expect(within(rules).getAllByText('C · 待接入')).toHaveLength(3)
  const todos = screen.getByRole('region', { name: '绩效待办清单' })
  expect(within(todos).getByText('评分差异预警')).toBeTruthy()
  expect(within(todos).getByText('绩效申诉待处理')).toBeTruthy()
})

it('绩效待办清单展示具体员工事项并可进入对应单据台账', async () => {
  mockRows({
    'performance-cycles': [{ id: 2, period: '2026-12', cycle_no: 'PC-2', status: 'OPEN' }],
    'performance-results': [{ id: 1, cycle_id: 2, employee_id: 7, status: 'DRAFT', coefficient: 1.0,
      _reference_labels: { employee_id: '张三' } }],
    'performance-appeals': [{ id: 11, employee_id: 7, appeal_no: 'AP-1', status: 'SUBMITTED',
      _reference_labels: { employee_id: '张三' } }],
    'improvement-plans': [],
  })
  const schemaMap = {
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
    'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿' }),
    'performance-appeals': schemaOf('绩效申诉', 'status', { SUBMITTED: '已提交' }),
    'improvement-plans': schemaOf('改进计划', 'status', { ACTIVE: '进行中' }),
  }
  const openRecord = vi.fn()
  render(<HrDomainNavigationProvider value={openRecord}>
    <HrPerformanceOverview schemaMap={schemaMap} today="2026-12-08" />
  </HrDomainNavigationProvider>)
  const todos = await screen.findByRole('region', { name: '绩效待办清单' })
  expect(within(todos).getByText('结果待确认')).toBeTruthy()
  expect(within(todos).getAllByText('张三').length).toBeGreaterThan(0)
  fireEvent.click(within(todos).getByRole('button', { name: '查看申诉' }))
  expect(openRecord).toHaveBeenCalledWith('performance-appeals', 'AP-1', '11')
  fireEvent.click(within(todos).getByRole('button', { name: '查看结果' }))
  expect(openRecord).toHaveBeenCalledWith('performance-results', '', '1')
})

it('绩效总览在周期权限受限时给出提示并保留其他目录数据', async () => {
  source.fetchHrRecordPage.mockImplementation(async (resource: string) => {
    if (resource === 'performance-cycles') throw new BusinessReadError(403)
    if (resource === 'performance-results') return { items: [{ id: 1, cycle_id: 1, status: 'DRAFT', coefficient: 1.0 }], total: 1 }
    return { items: [], total: 0 }
  })
  render(<HrPerformanceOverview schemaMap={{ 'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿' }) }}
    today="2026-12-08" />)
  expect(await screen.findByText('部分绩效数据不可用：绩效周期权限受限。')).toBeTruthy()
  const metrics = screen.getByRole('region', { name: '绩效运行关键指标' })
  await waitFor(() => { expect(within(metrics).getByText('绩效结果').nextSibling?.textContent).toBe('1') })
  expect(within(metrics).getByText('当前周期').nextSibling?.textContent).toBe('— — —')
})

it('薪酬运行总览展示发薪前核对、批次节点、风险与口径待接入', async () => {
  mockRows({
    'payroll-runs': [{
      id: 1, period: '2026-12', run_no: 'PAY-1', status: 'PENDING_CONFIRM', variance_review_status: 'PENDING',
      reviewed_at: '2026-12-18T02:00:00Z', confirmed_at: null, delivered_at: null, paid_at: null,
    }],
    'payroll-items': [{ id: 11, run_id: 1, coefficient: null, gross_cents: 100000, variance_cents: 500 }],
    'payroll-variance-tasks': [{ id: 3, payroll_item_id: 11, status: 'pending', deadline: '2026-12-05T10:00:00Z' }],
  })
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { PENDING_CONFIRM: '待确认' }, [
      { name: 'variance_review_status', title: '差异复核状态', enumLabels: { PENDING: '待复核' } },
    ]),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-variance-tasks': schemaOf('工资差异处理', 'status', { pending: '待处理' }),
  }
  render(<HrPayrollOverview schemaMap={schemaMap} today="2026-12-08" />)
  expect(await screen.findByText('2026-12 · PAY-1')).toBeTruthy()
  const checks = screen.getByRole('region', { name: '发薪前核对清单' })
  expect(within(checks).getByText('绩效系数')).toBeTruthy()
  expect(within(checks).getAllByText('待核对').length).toBeGreaterThanOrEqual(3)
  const milestones = screen.getByRole('region', { name: '工资批次关键节点' })
  expect(within(milestones).getByText('2026-12-18 10:00')).toBeTruthy()
  expect(within(milestones).getAllByText('未登记').length).toBe(3)
  const risks = screen.getByRole('region', { name: '薪酬待处理与风险' })
  expect(within(risks).getByText('缺绩效系数')).toBeTruthy()
  expect(within(risks).getByText('差异任务待处理')).toBeTruthy()
  const todos = screen.getByRole('region', { name: '薪酬待办清单' })
  expect(within(todos).getByText('缺绩效系数')).toBeTruthy()
  expect(within(todos).getByText('差异任务待处理')).toBeTruthy()
  expect(within(todos).getByText(/已超期/u)).toBeTruthy()
  const rules = screen.getByRole('region', { name: '薪酬口径与待接入' })
  expect(within(rules).getByText(/差异复核状态：待复核/u)).toBeTruthy()
  expect(within(rules).getAllByText('C · 待接入')).toHaveLength(3)
})

it('薪酬待办清单展示员工与差异任务并可进入对应单据台账', async () => {
  mockRows({
    'payroll-runs': [{ id: 1, period: '2026-12', run_no: 'PAY-1', status: 'DRAFT' }],
    'payroll-items': [{ id: 11, run_id: 1, employee_id: 8, coefficient: 1.0, gross_cents: 100000, variance_cents: 500,
      _reference_labels: { employee_id: '赵六' } }],
    'payroll-variance-tasks': [{ id: 3, task_no: 'VT-1', payroll_item_id: 11, status: 'pending',
      deadline: '2026-12-05T10:00:00+08:00' }],
  })
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { DRAFT: '草稿' }),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-variance-tasks': schemaOf('工资差异处理', 'status', { pending: '待处理' }, [
      { name: 'task_no', title: '任务编号' },
    ]),
  }
  const openRecord = vi.fn()
  render(<HrDomainNavigationProvider value={openRecord}>
    <HrPayrollOverview schemaMap={schemaMap} today="2026-12-08" />
  </HrDomainNavigationProvider>)
  const todos = await screen.findByRole('region', { name: '薪酬待办清单' })
  expect(within(todos).getAllByText('赵六').length).toBeGreaterThan(0)
  expect(within(todos).getByText(/5.00 元/u)).toBeTruthy()
  fireEvent.click(within(todos).getByRole('button', { name: '查看差异任务' }))
  expect(openRecord).toHaveBeenCalledWith('payroll-variance-tasks', 'VT-1', '3')
})

it('刷新运行总览时保留已有内容而不整块替换为加载提示', async () => {
  mockRows({
    'performance-cycles': [{
      id: 2, period: '2026-12', cycle_no: 'PC-2', status: 'OPEN',
      target_due_date: '2026-12-05', scoring_start_date: '2026-12-06', scoring_end_date: '2026-12-10',
    }],
    'performance-results': [{ id: 1, cycle_id: 2, status: 'DRAFT', coefficient: 1.0 }],
  })
  render(<HrPerformanceOverview schemaMap={{
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
    'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿' }),
  }} today="2026-12-08" />)
  expect(await screen.findByText('PC-2 · 2026-12')).toBeTruthy()
  source.fetchHrRecordPage.mockImplementation(() => new Promise(() => {}))
  fireEvent.click(screen.getByRole('button', { name: '刷新' }))
  expect(screen.getByText('PC-2 · 2026-12')).toBeTruthy()
  expect(screen.queryByText('正在读取绩效运行数据…')).toBeNull()
})

it('薪酬总览在目录读取失败时提示不可用且不渲染核对结果', async () => {
  source.fetchHrRecordPage.mockRejectedValue(new Error('network'))
  render(<HrPayrollOverview schemaMap={{}} today="2026-12-08" />)
  expect(await screen.findByText(/部分薪酬数据不可用：工资批次读取失败/u)).toBeTruthy()
  expect(screen.getByText('暂无工资批次，无法生成发薪前核对项。')).toBeTruthy()
  expect(screen.getByText('暂无工资批次节点数据。')).toBeTruthy()
})
