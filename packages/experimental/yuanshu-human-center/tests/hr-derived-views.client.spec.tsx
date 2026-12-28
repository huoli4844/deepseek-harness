// @vitest-environment jsdom
/** 人力专题视图回归：入职清单、试用日历、离职交接与发薪校验只展示真实字段状态。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrEmployeeChanges } from '../src/client/modules/human-center/HrEmployeeChanges.tsx'
import { HrContractTracker } from '../src/client/modules/human-center/HrContractTracker.tsx'
import { HrPayrollSheet } from '../src/client/modules/human-center/HrPayrollSheet.tsx'
import { HrPerformanceReview } from '../src/client/modules/human-center/HrPerformanceReview.tsx'
import { HrRecruitmentProgress } from '../src/client/modules/human-center/HrRecruitmentProgress.tsx'
import { HrSuccessionBoard } from '../src/client/modules/human-center/HrSuccessionBoard.tsx'
import { HrOnboardingChecklist } from '../src/client/modules/human-center/HrOnboardingChecklist.tsx'
import { HrDomainNavigationProvider } from '../src/client/modules/human-center/hr-domain-navigation.tsx'
import { HrProbationCalendar } from '../src/client/modules/human-center/HrProbationCalendar.tsx'
import { HrExitHandoverBoard } from '../src/client/modules/human-center/HrExitHandoverBoard.tsx'
import { HrPayrollBlockers } from '../src/client/modules/human-center/HrPayrollBlockers.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchHrRecordPage: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

type RowsByResource = Readonly<Record<string, readonly Record<string, unknown>[]>>

function mockResources(rows: RowsByResource): void {
  source.fetchHrRecordPage.mockImplementation(async (resource: string) => {
    const items = rows[resource] ?? []
    return { items, total: items.length }
  })
}

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>,
  fields: readonly { name: string; title: string; enumLabels?: Readonly<Record<string, string>> }[] = []): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: fields.map(field => ({ ...field, type: 'string', widget: 'input', enumLabels: field.enumLabels ?? {} })),
  }
}

afterEach(() => { cleanup(); source.fetchHrRecordPage.mockReset() })

it('招聘进展展示应聘阶段、面试超期与 Offer 带宽核对', async () => {
  mockResources({
    applications: [
      { id: 101, candidate_id: 11, request_id: 5, status: 'APPLIED', match_score: 88,
        _reference_labels: { candidate_id: '张三', request_id: 'HRQ-1', recruiter_user_id: '招聘负责人甲' } },
      { id: 102, candidate_id: 12, status: 'REJECTED', _reference_labels: { candidate_id: '李四' } },
    ],
    candidates: [],
    interviews: [{ id: 1, application_id: 101, interview_no: 'ITV-1', scheduled_at: '2026-12-22T10:00:00', feedback_due_at: '2026-12-20T10:00:00',
      status: 'SCHEDULED', stage_code: 'FIRST_INTERVIEW', _reference_labels: { interviewer_user_id: '面试官甲' } }],
    offers: [{ id: 1, candidate_id: 11, offer_no: 'OF-1', proposed_salary_cents: 3950000, salary_band_cents: 3800000,
      expiration_date: '2026-12-30', status: 'SENT', planned_start_date: '2027-01-15', letter_file_id: 7, signed_file_id: null,
      _reference_labels: { candidate_id: '张三' } }],
  })
  const schemaMap = {
    applications: schemaOf('岗位应聘记录', 'status', { APPLIED: '已投递', REJECTED: '已淘汰' }),
    interviews: schemaOf('面试安排', 'status', { SCHEDULED: '已安排' }, [{ name: 'stage_code', title: '招聘阶段', enumLabels: { FIRST_INTERVIEW: '初试' } }]),
    offers: schemaOf('录用单', 'status', { SENT: '已发函' }),
    candidates: schemaOf('候选人', 'status', { CANDIDATE: '候选人' }),
  }
  render(<HrRecruitmentProgress schemaMap={schemaMap} today="2026-12-21" />)
  expect(await screen.findByText('应聘阶段分布')).toBeTruthy()
  expect(screen.getAllByText('张三').length).toBeGreaterThan(0)
  expect(screen.getByText('面试官甲')).toBeTruthy()
  expect(screen.getByText('2026-12-20 已超期')).toBeTruthy()
  expect(screen.getByText('超带宽上限')).toBeTruthy()
  expect(screen.getByText('39,500.00 元')).toBeTruthy()
  expect(screen.getByText(/Offer 函件已关联 · 签署凭证未关联/)).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索招聘单据' }), { target: { value: '李四' } })
  expect(screen.queryByText('张三')).toBeNull()
  expect(screen.getByText('李四')).toBeTruthy()
  expect(screen.getByText('没有匹配的面试安排。')).toBeTruthy()
  expect(screen.getByText('没有匹配的录用单。')).toBeTruthy()
})

it('员工变动对照提示生效日风险并展示变动后目标字段', async () => {
  mockResources({
    'employee-changes': [{ id: 1, employee_id: 8, change_no: 'BD-1', change_type: 'TRANSFER', effective_date: '2026-12-01',
      approval_status: 'PENDING', target_department_id: 2, target_position_id: 3, target_monthly_salary_cents: 1200000,
      contract_change_required: true,
      _reference_labels: { employee_id: '张三', target_department_id: '质量部', target_position_id: '质量工程师' } }],
  })
  const schema = schemaOf('员工变动', 'approval_status', { PENDING: '待审批', APPLIED: '已生效' }, [
    { name: 'change_type', title: '变动类型', enumLabels: { TRANSFER: '调岗' } },
  ])
  render(<HrEmployeeChanges schemaMap={{ 'employee-changes': schema }} today="2026-12-21" />)
  expect(await screen.findByText('张三')).toBeTruthy()
  expect(screen.getByText('调岗')).toBeTruthy()
  expect(screen.getByText('质量部')).toBeTruthy()
  expect(screen.getByText('质量工程师')).toBeTruthy()
  expect(screen.getByText('12,000.00 元')).toBeTruthy()
  expect(screen.getByText('已过生效日')).toBeTruthy()
  expect(screen.getByText(/有 1 条变动单生效日期早于今天但仍处于审批中/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /已生效 0/u }))
  expect(screen.getByText('没有匹配的员工变动记录。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /全部 1/u }))
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索员工变动' }), { target: { value: '质量部' } })
  expect(screen.getByText('张三')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索员工变动' }), { target: { value: '不存在' } })
  expect(screen.getByText('没有匹配的员工变动记录。')).toBeTruthy()
})

it('绩效结果确认展示缺系数、校准改档、差异预警与一票否决', async () => {
  mockResources({
    'performance-results': [
      { id: 1, employee_id: 8, cycle_id: 1, coefficient: null, calibration_score: 80, calibration_reason: '校准说明',
        spread_warning: true, veto_flag: false, status: 'CALIBRATED', feedback_at: '2026-12-18T01:51:00+08:00',
        _reference_labels: { employee_id: '张三' } },
      { id: 2, employee_id: 9, cycle_id: 1, coefficient: 1.2, status: 'CONFIRMED', veto_flag: true, _reference_labels: { employee_id: '李四' } },
    ],
    'performance-cycles': [{ id: 1, period: '2026-11', cycle_no: 'PC-1', status: 'FEEDBACK' }],
  })
  const schemaMap = {
    'performance-results': schemaOf('绩效结果', 'status', { CALIBRATED: '已校准', CONFIRMED: '已确认' }),
    'performance-cycles': schemaOf('绩效周期', 'status', { FEEDBACK: '反馈中' }),
  }
  render(<HrPerformanceReview schemaMap={schemaMap} />)
  expect(await screen.findByText('张三')).toBeTruthy()
  expect(screen.getAllByText('PC-1 · 2026-11').length).toBe(2)
  expect(screen.getByText('未填写')).toBeTruthy()
  expect(screen.getByText('校准说明')).toBeTruthy()
  expect(screen.getAllByText('已校准').length).toBeGreaterThan(0)
  expect(screen.getAllByText('已确认').length).toBeGreaterThan(0)
  expect(screen.getByText(/存在缺绩效系数或一票否决的绩效结果/)).toBeTruthy()
})

it('办理视图行操作跳转到对应单据台账并携带编号关键字', async () => {
  mockResources({
    contracts: [{ id: 1, contract_no: 'HT-1', employee_id: 8, status: 'ACTIVE', end_date: '2026-12-31', _reference_labels: { employee_id: '张三' } }],
  })
  const schema = schemaOf('劳动合同', 'status', { ACTIVE: '生效中' })
  const open = vi.fn()
  render(<HrDomainNavigationProvider value={open}>
    <HrContractTracker schemaMap={{ contracts: schema }} today="2026-12-21" />
  </HrDomainNavigationProvider>)
  fireEvent.click(await screen.findByRole('button', { name: '查看单据' }))
  expect(open).toHaveBeenCalledWith('contracts', 'HT-1')
})

it('合同到期跟踪提示临期与已过期合同', async () => {
  mockResources({
    contracts: [
      { id: 1, contract_no: 'HT-1', employee_id: 8, contract_type: 'FIXED_TERM', start_date: '2026-01-01', end_date: '2026-12-31',
        renewal_count: 0, status: 'ACTIVE', _reference_labels: { employee_id: '张三' } },
      { id: 2, contract_no: 'HT-2', employee_id: 9, contract_type: 'FIXED_TERM', start_date: '2025-01-01', end_date: '2026-11-01',
        status: 'ACTIVE', _reference_labels: { employee_id: '李四' } },
    ],
  })
  const schema = schemaOf('劳动合同', 'status', { ACTIVE: '生效中' }, [
    { name: 'contract_type', title: '合同类型', enumLabels: { FIXED_TERM: '固定期限' } },
  ])
  render(<HrContractTracker schemaMap={{ contracts: schema }} today="2026-12-21" />)
  expect(await screen.findByText('HT-1')).toBeTruthy()
  expect(screen.getByText('10 天')).toBeTruthy()
  expect(screen.getByText('已过期 50 天')).toBeTruthy()
  expect(screen.getByText(/有 1 份合同已过到期日且状态未关闭/)).toBeTruthy()
  expect(screen.getByText(/有 1 份合同将在 60 天内到期/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /已过到期日 1/u }))
  expect(screen.queryByText('HT-1')).toBeNull()
  expect(screen.getByText('HT-2')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /60 天内到期 1/u }))
  expect(screen.getByText('HT-1')).toBeTruthy()
  expect(screen.queryByText('HT-2')).toBeNull()
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索合同' }), { target: { value: '查无此合同' } })
  expect(screen.getByText('没有匹配的劳动合同。')).toBeTruthy()
})

it('合同到期跟踪支持从风险卡进入时默认筛选临期与已过期合同', async () => {
  mockResources({
    contracts: [
      { id: 1, contract_no: 'HT-SOON', employee_id: 8, start_date: '2026-01-01', end_date: '2026-12-31', status: 'ACTIVE',
        _reference_labels: { employee_id: '张三' } },
      { id: 2, contract_no: 'HT-EXPIRED', employee_id: 9, start_date: '2025-01-01', end_date: '2026-11-01', status: 'ACTIVE',
        _reference_labels: { employee_id: '李四' } },
      { id: 3, contract_no: 'HT-LATER', employee_id: 10, start_date: '2026-01-01', end_date: '2027-08-01', status: 'ACTIVE',
        _reference_labels: { employee_id: '王五' } },
    ],
  })
  const schema = schemaOf('劳动合同', 'status', { ACTIVE: '生效中' })
  render(<HrContractTracker schemaMap={{ contracts: schema }} today="2026-12-21" initialFocus="focus:contract-due" />)
  expect(await screen.findByText('HT-SOON')).toBeTruthy()
  expect(screen.getByText('HT-EXPIRED')).toBeTruthy()
  expect(screen.queryByText('HT-LATER')).toBeNull()
  expect(screen.getByRole('button', { name: /临期及已过期 2/u }).getAttribute('aria-pressed')).toBe('true')
})

it('试用期届满日历支持从风险卡进入时默认只看已超期', async () => {
  mockResources({
    'probation-reviews': [
      { id: 1, employee_id: 8, review_no: 'PR-OVERDUE', due_date: '2026-12-18', status: 'NOT_STARTED',
        _reference_labels: { employee_id: '王五' } },
      { id: 2, employee_id: 9, review_no: 'PR-OPEN', due_date: '2026-12-25', status: 'NOT_STARTED',
        _reference_labels: { employee_id: '李四' } },
    ],
  })
  const schema = schemaOf('试用评估', 'status', { NOT_STARTED: '未开始', PASSED: '已通过' })
  render(<HrProbationCalendar schemaMap={{ 'probation-reviews': schema }} today="2026-12-21"
    initialFocus="focus:probation-overdue" />)
  const region = await screen.findByRole('region', { name: '试用期待办与超期' })
  expect(within(region).getByText('王五')).toBeTruthy()
  expect(within(region).queryByText('李四')).toBeNull()
  expect(within(region).getByText('当前筛选：已超期')).toBeTruthy()
})

it('工资表明细展示已登记金额且不推算实发', async () => {
  mockResources({
    'payroll-runs': [{ id: 1, period: '2026-12', run_no: 'PAY-1', status: 'CONFIRMED' }],
    'payroll-items': [{ id: 11, run_id: 1, employee_id: 8, coefficient: 1.2, performance_base_cents: 50000, gross_cents: 100000,
      deduction_cents: 5000, recovery_cents: 0, variance_cents: 0, status: 'LOCKED', _reference_labels: { employee_id: '张三' } }],
  })
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { CONFIRMED: '已确认' }),
    'payroll-items': schemaOf('员工工资明细', 'status', { LOCKED: '已锁定' }),
  }
  render(<HrPayrollSheet schemaMap={schemaMap} />)
  expect(await screen.findByText('张三')).toBeTruthy()
  expect(screen.getAllByText('1,000.00 元').length).toBeGreaterThan(0)
  expect(screen.getAllByText('50.00 元').length).toBeGreaterThan(0)
  expect(screen.getAllByText('已锁定').length).toBeGreaterThan(0)
  expect(screen.getByText(/本视图不推算/)).toBeTruthy()
})

it('关键岗位继任看板展示岗位标记、继任人员与准备状态', async () => {
  mockResources({
    'succession-plans': [{ id: 1, lifecycle_id: 10, successor_user_id: 20, development_plan: '轮岗培养', ready_date: '2027-01-01',
      status: 'READY', _reference_labels: { successor_user_id: '李四' } }],
    lifecycle: [{ id: 10, employee_id: 8, key_position_flag: true, status: 'REGULAR', _reference_labels: { employee_id: '王五' } }],
  })
  const schemaMap = {
    'succession-plans': schemaOf('关键岗位继任计划', 'status', { READY: '具备接任条件' }),
    lifecycle: schemaOf('员工生命周期', 'status', { REGULAR: '正式在职' }),
  }
  render(<HrSuccessionBoard schemaMap={schemaMap} />)
  expect(await screen.findByText('王五')).toBeTruthy()
  expect(screen.getAllByText('关键岗位').length).toBeGreaterThan(0)
  expect(screen.getByText('李四')).toBeTruthy()
  expect(screen.getByText('轮岗培养')).toBeTruthy()
  expect(screen.getAllByText('具备接任条件').length).toBeGreaterThan(0)
})

it('入职办理清单按录用单聚合材料、体检、背调与任务状态', async () => {
  mockResources({
    offers: [{ id: 1, offer_no: 'OF-1', candidate_id: 11, position_id: 2, planned_start_date: '2027-01-15', status: 'ACCEPTED',
      _reference_labels: { candidate_id: '张三', position_id: '后端工程师' } }],
    'onboarding-verifications': [{ id: 1, offer_id: 1, status: 'VERIFIED' }],
    'medical-checks': [{ id: 1, offer_id: 1, status: 'REVIEWED', result_code: 'FIT' }],
    'background-checks': [{ id: 1, offer_id: 1, status: 'REQUESTED', consent_file_id: 9, _reference_labels: { consent_file_id: '授权.pdf' } }],
    'onboarding-tasks': [
      { id: 1, candidate_id: 11, task_type: '签合同', status: 'COMPLETED' },
      { id: 2, candidate_id: 11, task_type: '领电脑', status: 'OPEN', due_date: '2020-01-01' },
    ],
  })
  const schemaMap: Record<string, HrResourceSchema> = {
    offers: schemaOf('录用单', 'status', { ACCEPTED: '已接受' }),
    'onboarding-verifications': schemaOf('入职材料核验', 'status', { VERIFIED: '已核验' }),
    'medical-checks': schemaOf('录用体检', 'status', { REVIEWED: '已复核' }, [{ name: 'result_code', title: '体检结论', enumLabels: { FIT: '合格' } }]),
    'background-checks': schemaOf('背景调查', 'status', { REQUESTED: '调查中' }),
    'onboarding-tasks': schemaOf('入职任务', 'status', { COMPLETED: '已完成', OPEN: '待处理' }),
  }
  render(<HrOnboardingChecklist schemaMap={schemaMap} />)
  expect(await screen.findByText('张三')).toBeTruthy()
  expect(screen.getByText('后端工程师')).toBeTruthy()
  expect(screen.getByText('已核验 ×1')).toBeTruthy()
  expect(screen.getByText('已复核 ×1')).toBeTruthy()
  expect(screen.getByText('调查中 ×1')).toBeTruthy()
  expect(screen.getByText('授权文件：授权.pdf')).toBeTruthy()
  expect(screen.getByText('完成 1 / 2')).toBeTruthy()
  expect(screen.getByText('逾期 1')).toBeTruthy()
})

it('试用期届满日历展示超期提示并可切换月份', async () => {
  mockResources({
    'probation-reviews': [
      { id: 1, employee_id: 8, review_no: 'PR-1', due_date: '2026-12-18', status: 'NOT_STARTED', _reference_labels: { employee_id: '王五' } },
      { id: 2, employee_id: 9, review_no: 'PR-2', due_date: '2026-12-25', status: 'PASSED', _reference_labels: { employee_id: '赵六' } },
    ],
  })
  const schema = schemaOf('试用评估', 'status', { NOT_STARTED: '未开始', PASSED: '已通过' })
  render(<HrProbationCalendar schemaMap={{ 'probation-reviews': schema }} today="2026-12-21" />)
  expect(await screen.findByText(/有 1 条试用评估已超过截止日期且未完成/)).toBeTruthy()
  expect(screen.getAllByText(/王五/).length).toBeGreaterThan(0)
  expect(screen.getByText('超期 3 天')).toBeTruthy()
  expect(screen.getByText('王五 · 未开始')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '上个月' }))
  expect(screen.getByText('2026 年 11 月')).toBeTruthy()
})

it('离职交接看板展示权限待回收、超期任务与真实进度', async () => {
  mockResources({
    offboardings: [{ id: 5, offboarding_no: 'OFF-5', employee_id: 7, last_work_date: '2026-12-20', status: 'HANDOVER',
      permission_revoke_status: 'PENDING', settlement_status: 'PENDING', _reference_labels: { employee_id: '陈默' } }],
    'offboarding-tasks': [
      { id: 1, offboarding_id: 5, task_type: '资料交接', status: 'COMPLETED' },
      { id: 2, offboarding_id: 5, task_type: '归还电脑', status: 'OPEN', due_date: '2026-12-15', owner_user_id: 3,
        _reference_labels: { owner_user_id: 'IT 管理员' } },
    ],
  })
  const schemaMap: Record<string, HrResourceSchema> = {
    offboardings: schemaOf('离职单', 'status', { HANDOVER: '交接中' }, [
      { name: 'permission_revoke_status', title: '权限回收状态', enumLabels: { PENDING: '待回收', COMPLETED: '已回收' } },
      { name: 'settlement_status', title: '离职结算状态', enumLabels: { PENDING: '待结算', COMPLETED: '已结算' } },
    ]),
    'offboarding-tasks': schemaOf('离职交接', 'status', { OPEN: '待处理', COMPLETED: '已完成' }),
  }
  render(<HrExitHandoverBoard schemaMap={schemaMap} today="2026-12-21" />)
  expect(await screen.findByText('陈默')).toBeTruthy()
  expect(screen.getByText('待回收')).toBeTruthy()
  expect(screen.getByText('待结算')).toBeTruthy()
  expect(screen.getByText('完成 1 / 2')).toBeTruthy()
  expect(screen.getByText('归还电脑')).toBeTruthy()
  expect(screen.getByText('IT 管理员')).toBeTruthy()
  expect(screen.getByText('逾期 6 天')).toBeTruthy()
})

it('发薪前校验列出缺项、差额与关联差异任务', async () => {
  mockResources({
    'payroll-runs': [{ id: 1, period: '2026-12', run_no: 'PAY-1', status: 'PENDING_CONFIRM', variance_review_status: 'PENDING' }],
    'payroll-items': [
      { id: 11, run_id: 1, employee_id: 8, coefficient: null, gross_cents: 100000, status: 'DRAFT', _reference_labels: { employee_id: '张三' } },
      { id: 12, run_id: 1, employee_id: 9, coefficient: 1.2, gross_cents: null, status: 'DRAFT', variance_cents: 500, _reference_labels: { employee_id: '李四' } },
    ],
    'payroll-variance-tasks': [{ id: 3, payroll_item_id: 12, title: '核对差额', owner_user_id: 2,
      deadline: '2026-12-25T10:00:00Z', status: 'pending', _reference_labels: { owner_user_id: '王主管' } }],
  })
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { PENDING_CONFIRM: '待确认' }, [
      { name: 'variance_review_status', title: '差异复核状态', enumLabels: { PENDING: '待复核' } },
    ]),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-variance-tasks': schemaOf('工资差异处理', 'status', { pending: '待处理' }),
  }
  render(<HrPayrollBlockers schemaMap={schemaMap} />)
  await waitFor(() => { expect(screen.getAllByText('缺绩效系数').length).toBeGreaterThan(0) })
  expect(screen.getAllByText('缺应发工资').length).toBeGreaterThan(0)
  expect(screen.getByText('差额 5.00 元')).toBeTruthy()
  expect(screen.getByText('核对差额')).toBeTruthy()
  expect(screen.getByText('王主管')).toBeTruthy()
  expect(screen.getAllByText('— — —').length).toBeGreaterThan(0)
})
