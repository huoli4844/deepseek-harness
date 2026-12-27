// @vitest-environment jsdom
/** 绩效深化与薪酬科目办理视图渲染回归：表格、统计、占位与状态按真实字段展示。 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrPerformanceScoring } from '../src/client/modules/human-center/HrPerformanceScoring.tsx'
import { HrPerformanceGoals } from '../src/client/modules/human-center/HrPerformanceGoals.tsx'
import { HrPerformanceRecovery } from '../src/client/modules/human-center/HrPerformanceRecovery.tsx'
import { HrPayrollComponents } from '../src/client/modules/human-center/HrPayrollComponents.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchHrRecordPage: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

type FieldSpec = { name: string; title: string; enumLabels?: Readonly<Record<string, string>> }

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>,
  fields: readonly FieldSpec[] = []): HrResourceSchema {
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

it('双维评分与调用关系视图展示周期选择、任务表与评分单表', async () => {
  mockRows({
    'performance-cycles': [{ id: 2, period: '2026-12', cycle_no: 'PC-12', status: 'OPEN' }],
    'performance-assignments': [{
      id: 101, cycle_id: 2, employee_id: 8, scorer_user_id: 7, scorer_type: 'CALLER', weight_bps: 6000,
      center_code: 'C01', status: 'PENDING', _reference_labels: { employee_id: '张三', scorer_user_id: '李四' },
    }],
    'performance-scores': [{
      id: 201, assignment_id: 101, employee_id: 8, cycle_id: 2, business_score: 90, management_score: 88,
      total_score: 89, facts: null, veto_flag: false, status: 'DRAFT',
    }],
  })
  render(<HrPerformanceScoring schemaMap={{
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }, [{ name: 'cycle_no', title: '周期编号' }]),
    'performance-assignments': schemaOf('评分任务', 'status', { PENDING: '待评分' }, [
      { name: 'scorer_type', title: '评分人类型', enumLabels: { CALLER: '调用人' } },
    ]),
    'performance-scores': schemaOf('绩效评分', 'status', { DRAFT: '草稿' }),
  }} />)
  expect(await screen.findByRole('region', { name: '评分任务与调用关系' })).toBeTruthy()
  expect(screen.getByText(/当前周期：2026-12 · PC-12/u)).toBeTruthy()
  expect(screen.getByRole('search', { name: '双维评分筛选' })).toBeTruthy()
  const tasks = screen.getByRole('region', { name: '评分任务与调用关系' })
  expect(within(tasks).getByText('张三')).toBeTruthy()
  expect(within(tasks).getByText('调用人')).toBeTruthy()
  expect(within(tasks).getByText('60%')).toBeTruthy()
  const sheets = screen.getByRole('region', { name: '双维评分单' })
  expect(within(sheets).getByText('李四')).toBeTruthy()
  expect(within(sheets).getByText('未填写')).toBeTruthy()
  expect(screen.getByText(/1 条评分单缺事实依据/u)).toBeTruthy()
})

it('月度目标与评分维度视图展示目标与维度表，失败资源给出提示', async () => {
  mockRows({
    'performance-goals': [{
      id: 1, employee_id: 8, goal_title: '交付准时率', target_description: '按期交付', baseline_value: 80,
      target_value: 95, measure_unit: '%', weight_bps: 5000, evidence_requirement: '交付记录', status: 'SUBMITTED',
      _reference_labels: { employee_id: '张三' },
    }],
    'performance-score-dimensions': [{
      id: 301, score_id: 201, dimension_code: 'D1', dimension_name: '结果质量', score: 90, weight_bps: 6000, evidence: '',
    }],
    'performance-scores': [{ id: 201, employee_id: 8, status: 'SUBMITTED', _reference_labels: { employee_id: '张三' } }],
  })
  render(<HrPerformanceGoals schemaMap={{
    'performance-goals': schemaOf('月度目标', 'status', { SUBMITTED: '待确认' }),
    'performance-score-dimensions': schemaOf('评分维度', 'status', {}),
    'performance-scores': schemaOf('绩效评分', 'status', { SUBMITTED: '已提交' }),
  }} />)
  expect(await screen.findByRole('region', { name: '月度目标' })).toBeTruthy()
  expect(within(screen.getByRole('region', { name: '月度目标' })).getByText('交付准时率')).toBeTruthy()
  const dimensions = screen.getByRole('region', { name: '评分维度' })
  expect(within(dimensions).getByText('结果质量')).toBeTruthy()
  expect(within(dimensions).getByText('未填写')).toBeTruthy()
  expect(screen.getByText(/1 个月度目标待确认；1 条评分维度缺证据说明/u)).toBeTruthy()
})

it('改进任务与补救补发视图展示超期、待审批与已批准金额', async () => {
  mockRows({
    'improvement-plans': [{ id: 1, plan_no: 'IP-1', employee_id: 9, status: 'ACTIVE', _reference_labels: { employee_id: '王五' } }],
    'improvement-tasks': [{
      id: 1, plan_id: 1, title: '完成复盘', task_type: 'daily', acceptance_standard: '提交复盘报告',
      due_date: '2026-12-05', status: 'OPEN', evidence_ref: null,
    }],
    'performance-recoveries': [{
      id: 1, recovery_no: 'RC-1', employee_id: 8, improvement_plan_id: 1, deduction_period: '2026-11',
      deduction_base_cents: 100000, annual_deduction_cap_cents: 500000, requested_amount_cents: 80000,
      approved_amount_cents: 80000, redline_flag: false, eligibility_result: 'ELIGIBLE', status: 'APPROVED',
      _reference_labels: { employee_id: '赵六' },
    }],
  })
  render(<HrPerformanceRecovery schemaMap={{
    'improvement-plans': schemaOf('改进计划', 'status', { ACTIVE: '进行中' }),
    'improvement-tasks': schemaOf('改进任务', 'status', { OPEN: '待开始' }),
    'performance-recoveries': schemaOf('补救补发', 'status', { APPROVED: '已批准' }, [
      { name: 'eligibility_result', title: '认定结果', enumLabels: { ELIGIBLE: '达成' } },
    ]),
  }} today="2026-12-08" />)
  expect(await screen.findByRole('region', { name: '改进任务' })).toBeTruthy()
  expect(within(screen.getByRole('region', { name: '改进任务' })).getByText('完成复盘')).toBeTruthy()
  const recoveries = screen.getByRole('region', { name: '补救与补发' })
  expect(within(recoveries).getByText('RC-1')).toBeTruthy()
  expect(within(recoveries).getByText('达成')).toBeTruthy()
  await waitFor(() => { expect(screen.getAllByText('800.00 元').length).toBeGreaterThanOrEqual(2) })
  expect(screen.getByText(/1 条改进任务超过截止日未完成；1 条改进任务未填写证据凭证/u)).toBeTruthy()
})

it('薪酬科目明细视图关联员工与批次并展示作废和未匹配提示', async () => {
  mockRows({
    'payroll-runs': [{ id: 1, period: '2026-12', run_no: 'PAY-1', status: 'DRAFT' }],
    'payroll-items': [{ id: 11, run_id: 1, employee_id: 8, status: 'DRAFT', _reference_labels: { employee_id: '钱七' } }],
    'payroll-components': [
      { id: 1, payroll_item_id: 11, component_code: 'BASE', component_name: '基本工资', amount_cents: 800000,
        source_type: 'BASE', source_ref: 'S-1', status: 'CALCULATED' },
      { id: 2, payroll_item_id: 99, component_code: 'BONUS', component_name: '奖金', amount_cents: 200000, status: 'VOIDED' },
    ],
  })
  render(<HrPayrollComponents schemaMap={{
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-components': schemaOf('工资科目', 'status', { CALCULATED: '已计算', VOIDED: '已作废' }),
    'payroll-runs': schemaOf('工资批次', 'status', { DRAFT: '草稿' }, [{ name: 'run_no', title: '批次编号' }]),
  }} />)
  expect(await screen.findByRole('region', { name: '工资科目明细' })).toBeTruthy()
  const panel = screen.getByRole('region', { name: '工资科目明细' })
  expect(within(panel).getByText('基本工资')).toBeTruthy()
  expect(within(panel).getByText('钱七')).toBeTruthy()
  expect(within(panel).getByText('2026-12 · PAY-1')).toBeTruthy()
  expect(within(panel).getByText('8,000.00 元')).toBeTruthy()
  expect(screen.getAllByText('8,000.00 元').length).toBeGreaterThanOrEqual(2)
  expect(screen.getByText(/1 条工资科目已作废；1 条工资科目未匹配到当前可见工资明细/u)).toBeTruthy()
})
