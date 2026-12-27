// @vitest-environment jsdom
/** 绩效办理视图筛选回归：关键字、状态、只看异常、重置与风险下钻标签。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrPerformanceGoals } from '../src/client/modules/human-center/HrPerformanceGoals.tsx'
import { HrPerformanceRecovery } from '../src/client/modules/human-center/HrPerformanceRecovery.tsx'
import { HrPerformanceReview } from '../src/client/modules/human-center/HrPerformanceReview.tsx'
import { HrPerformanceScoring } from '../src/client/modules/human-center/HrPerformanceScoring.tsx'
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

it('绩效结果确认支持关键字、状态、只看异常与重置', async () => {
  mockRows({
    'performance-results': [
      { id: 1, employee_id: 8, cycle_id: 1, coefficient: null, spread_warning: true, status: 'DRAFT',
        _reference_labels: { employee_id: '张三' } },
      { id: 2, employee_id: 9, cycle_id: 1, coefficient: 1.2, status: 'CONFIRMED', veto_flag: false,
        _reference_labels: { employee_id: '李四' } },
    ],
    'performance-cycles': [{ id: 1, period: '2026-12', cycle_no: 'PC-12', status: 'OPEN' }],
  })
  render(<HrPerformanceReview schemaMap={{
    'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿', CONFIRMED: '已确认' }),
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
  }} />)
  expect(await screen.findByText('张三')).toBeTruthy()
  const toolbar = screen.getByRole('search', { name: '绩效结果确认筛选' })
  fireEvent.change(within(toolbar).getByPlaceholderText('编号、姓名或标题'), { target: { value: '李四' } })
  expect(within(toolbar).getByText('筛选后 1 条 / 共 2 条')).toBeTruthy()
  expect(screen.queryByText('张三')).toBeNull()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  expect(within(toolbar).getByText('筛选后 2 条 / 共 2 条')).toBeTruthy()
  fireEvent.change(within(toolbar).getByRole('combobox', { name: '绩效结果确认筛选状态' }),
    { target: { value: 'CONFIRMED' } })
  expect(within(toolbar).getByText('筛选后 1 条 / 共 2 条')).toBeTruthy()
  expect(screen.queryByText('张三')).toBeNull()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  fireEvent.click(within(toolbar).getByRole('checkbox', { name: '只看异常' }))
  expect(within(toolbar).getByText('筛选后 1 条 / 共 2 条')).toBeTruthy()
  expect(screen.queryByText('李四')).toBeNull()
})

it('绩效结果确认按风险筛选保留对应记录并支持清除风险标签', async () => {
  mockRows({
    'performance-results': [
      { id: 1, employee_id: 8, cycle_id: 1, coefficient: null, status: 'DRAFT',
        _reference_labels: { employee_id: '张三' } },
      { id: 2, employee_id: 9, cycle_id: 1, coefficient: 1.2, status: 'CONFIRMED', veto_flag: true,
        _reference_labels: { employee_id: '李四' } },
    ],
    'performance-cycles': [{ id: 1, period: '2026-12', cycle_no: 'PC-12', status: 'OPEN' }],
  })
  const onFilterChange = vi.fn()
  render(<HrPerformanceReview schemaMap={{
    'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿', CONFIRMED: '已确认' }),
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
  }} filter={{ keyword: '', status: '', onlyAbnormal: false, issue: 'missing-coefficient' }}
  onFilterChange={onFilterChange} />)
  expect(await screen.findByText('张三')).toBeTruthy()
  expect(screen.queryByText('李四')).toBeNull()
  expect(screen.getByText('筛选后 1 条 / 共 2 条')).toBeTruthy()
  expect(screen.getByText(/风险：缺绩效系数/u)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '清除风险筛选' }))
  expect(onFilterChange).toHaveBeenCalledWith({ keyword: '', status: '', onlyAbnormal: false, issue: '' })
})

it('双维评分筛选同时作用于评分任务与评分单', async () => {
  mockRows({
    'performance-cycles': [{ id: 2, period: '2026-12', cycle_no: 'PC-12', status: 'OPEN' }],
    'performance-assignments': [
      { id: 101, cycle_id: 2, employee_id: 8, scorer_user_id: 7, scorer_type: 'CALLER', weight_bps: 6000,
        status: 'PENDING', _reference_labels: { employee_id: '张三', scorer_user_id: '李四' } },
      { id: 102, cycle_id: 2, employee_id: 8, scorer_user_id: 9, scorer_type: 'MANAGER', weight_bps: 4000,
        status: 'SUBMITTED', _reference_labels: { employee_id: '张三', scorer_user_id: '王五' } },
    ],
    'performance-scores': [
      { id: 201, assignment_id: 101, employee_id: 8, cycle_id: 2, total_score: 82, facts: null,
        veto_flag: false, status: 'DRAFT' },
      { id: 202, assignment_id: 102, employee_id: 8, cycle_id: 2, total_score: 89, facts: '完成交付',
        veto_flag: false, status: 'SUBMITTED' },
    ],
  })
  render(<HrPerformanceScoring schemaMap={{
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }, [{ name: 'cycle_no', title: '周期编号' }]),
    'performance-assignments': schemaOf('评分任务', 'status', { PENDING: '待评分', SUBMITTED: '已提交' }, [
      { name: 'scorer_type', title: '评分人类型', enumLabels: { CALLER: '调用人', MANAGER: '直接上级' } },
    ]),
    'performance-scores': schemaOf('绩效评分', 'status', { DRAFT: '草稿', SUBMITTED: '已提交' }),
  }} />)
  expect(await screen.findByRole('region', { name: '评分任务与调用关系' })).toBeTruthy()
  const toolbar = screen.getByRole('search', { name: '双维评分筛选' })
  expect(within(toolbar).getByText('任务 2 条 · 评分单 2 条')).toBeTruthy()
  fireEvent.change(within(toolbar).getByPlaceholderText('编号、姓名或标题'), { target: { value: '王五' } })
  expect(within(toolbar).getByText('任务 1 条 · 评分单 1 条')).toBeTruthy()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  fireEvent.click(within(toolbar).getByRole('checkbox', { name: '只看异常' }))
  expect(within(toolbar).getByText('任务 1 条 · 评分单 1 条')).toBeTruthy()
  fireEvent.click(within(toolbar).getByRole('checkbox', { name: '只看异常' }))
  fireEvent.change(within(toolbar).getByRole('combobox', { name: '双维评分筛选状态' }),
    { target: { value: 'DRAFT' } })
  expect(within(toolbar).getByText('任务 2 条 · 评分单 1 条')).toBeTruthy()
})

it('月度目标与评分维度按周期筛选，并支持目标状态与关键字筛选', async () => {
  mockRows({
    'performance-goals': [
      { id: 1, cycle_id: 2, employee_id: 8, goal_title: '交付准时率', target_description: '按期交付',
        target_value: 95, weight_bps: 5000, evidence_requirement: '交付记录', status: 'DRAFT',
        _reference_labels: { employee_id: '张三' } },
      { id: 2, cycle_id: 1, employee_id: 9, goal_title: '质量改进', target_description: '返工率下降',
        target_value: 2, weight_bps: 5000, evidence_requirement: '返工记录', status: 'SUBMITTED',
        _reference_labels: { employee_id: '李四' } },
    ],
    'performance-scores': [
      { id: 201, cycle_id: 2, employee_id: 8, status: 'SUBMITTED', _reference_labels: { employee_id: '张三' } },
      { id: 202, cycle_id: 1, employee_id: 9, status: 'SUBMITTED', _reference_labels: { employee_id: '李四' } },
    ],
    'performance-score-dimensions': [
      { id: 301, score_id: 201, dimension_code: 'D1', dimension_name: '结果质量', score: 90, weight_bps: 6000, evidence: '' },
      { id: 302, score_id: 202, dimension_code: 'D2', dimension_name: '协作', score: 85, weight_bps: 4000, evidence: '验收记录' },
    ],
  })
  render(<HrPerformanceGoals schemaMap={{
    'performance-goals': schemaOf('月度目标', 'status', { DRAFT: '草稿', SUBMITTED: '待确认' }),
    'performance-score-dimensions': schemaOf('评分维度', 'status', {}),
    'performance-scores': schemaOf('绩效评分', 'status', { SUBMITTED: '已提交' }),
  }} cycleId="2" />)
  expect(await screen.findByRole('region', { name: '月度目标' })).toBeTruthy()
  expect(screen.getByText('交付准时率')).toBeTruthy()
  expect(screen.queryByText('质量改进')).toBeNull()
  expect(screen.getByText('结果质量')).toBeTruthy()
  expect(screen.queryByText('协作')).toBeNull()
  const toolbar = screen.getByRole('search', { name: '月度目标与评分维度筛选' })
  expect(within(toolbar).getByText('目标 1 条 · 维度 1 条')).toBeTruthy()
  fireEvent.change(within(toolbar).getByPlaceholderText('编号、姓名或标题'), { target: { value: '无匹配目标' } })
  expect(within(toolbar).getByText('目标 0 条 · 维度 0 条')).toBeTruthy()
  expect(screen.getByText('当前筛选条件下没有月度目标。')).toBeTruthy()
  expect(screen.getByText('当前筛选条件下没有评分维度。')).toBeTruthy()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  fireEvent.change(within(toolbar).getByRole('combobox', { name: '月度目标与评分维度筛选状态' }),
    { target: { value: 'SUBMITTED' } })
  expect(within(toolbar).getByText('目标 0 条 · 维度 1 条')).toBeTruthy()
  await waitFor(() => { expect(screen.getByText('当前筛选条件下没有月度目标。')).toBeTruthy() })
})

it('改进任务与补救补发支持关键字与只看异常筛选', async () => {
  mockRows({
    'improvement-plans': [{ id: 1, plan_no: 'IP-1', employee_id: 9, status: 'ACTIVE', _reference_labels: { employee_id: '王五' } }],
    'improvement-tasks': [
      { id: 1, plan_id: 1, title: '完成复盘', task_type: 'daily', acceptance_standard: '提交复盘报告',
        due_date: '2026-12-05', status: 'OPEN', evidence_ref: null },
      { id: 2, plan_id: 1, title: '完成训练', task_type: 'daily', acceptance_standard: '通过考试',
        due_date: '2026-12-20', status: 'COMPLETED', evidence_ref: 'file-1' },
    ],
    'performance-recoveries': [
      { id: 1, recovery_no: 'RC-1', employee_id: 8, improvement_plan_id: 1, deduction_period: '2026-11',
        approved_amount_cents: 80000, redline_flag: false, eligibility_result: 'ELIGIBLE', status: 'APPROVED',
        _reference_labels: { employee_id: '赵六' } },
      { id: 2, recovery_no: 'RC-2', employee_id: 8, improvement_plan_id: 1, deduction_period: '2026-12',
        approved_amount_cents: 0, redline_flag: true, eligibility_result: 'INELIGIBLE', status: 'PENDING_REVIEW',
        _reference_labels: { employee_id: '赵六' } },
    ],
  })
  render(<HrPerformanceRecovery schemaMap={{
    'improvement-plans': schemaOf('改进计划', 'status', { ACTIVE: '进行中' }),
    'improvement-tasks': schemaOf('改进任务', 'status', { OPEN: '待开始', COMPLETED: '已完成' }),
    'performance-recoveries': schemaOf('补救补发', 'status', { APPROVED: '已批准', PENDING_REVIEW: '待复核' }, [
      { name: 'eligibility_result', title: '认定结果', enumLabels: { ELIGIBLE: '达成', INELIGIBLE: '未达成' } },
    ]),
  }} today="2026-12-08" />)
  expect(await screen.findByRole('region', { name: '改进任务' })).toBeTruthy()
  const toolbar = screen.getByRole('search', { name: '改进任务与补救补发筛选' })
  expect(within(toolbar).getByText('任务 2 条 · 补发 2 条')).toBeTruthy()
  fireEvent.change(within(toolbar).getByPlaceholderText('编号、姓名或标题'), { target: { value: '训练' } })
  expect(within(toolbar).getByText('任务 1 条 · 补发 0 条')).toBeTruthy()
  expect(within(screen.getByRole('region', { name: '改进任务' })).getByText('完成训练')).toBeTruthy()
  expect(screen.getByText('当前筛选条件下没有补救补发记录。')).toBeTruthy()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  fireEvent.click(within(toolbar).getByRole('checkbox', { name: '只看异常' }))
  expect(within(toolbar).getByText('任务 1 条 · 补发 1 条')).toBeTruthy()
  const recoveries = screen.getByRole('region', { name: '补救与补发' })
  expect(within(recoveries).getByText('RC-2')).toBeTruthy()
  expect(within(recoveries).queryByText('RC-1')).toBeNull()
})
