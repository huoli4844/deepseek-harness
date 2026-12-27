/** 绩效深化与薪酬科目视图模型测试：评分调用关系、目标维度、改进补救与科目核对。 */
import { expect, it } from 'vitest'
import { hrPerformanceScoring } from '../src/client/modules/human-center/hr-performance-scoring-viewmodel.ts'
import { hrPerformanceGoals } from '../src/client/modules/human-center/hr-performance-goals-viewmodel.ts'
import { hrPerformanceRecovery } from '../src/client/modules/human-center/hr-performance-recovery-viewmodel.ts'
import { hrPayrollComponents } from '../src/client/modules/human-center/hr-payroll-components-viewmodel.ts'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

type FieldSpec = { name: string; title: string; enumLabels?: Readonly<Record<string, string>> }

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>,
  fields: readonly FieldSpec[] = []): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: fields.map(field => ({ ...field, type: 'string', widget: 'input', enumLabels: field.enumLabels ?? {} })),
  }
}

it('双维评分按周期筛选任务与评分单，标出缺事实依据和一票否决', () => {
  const schemaMap = {
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }, [
      { name: 'cycle_no', title: '周期编号' },
    ]),
    'performance-assignments': schemaOf('评分任务', 'status',
      { PENDING: '待评分', SUBMITTED: '已提交', LOCKED: '已锁定' }, [
        { name: 'scorer_type', title: '评分人类型', enumLabels: { CALLER: '调用人', MANAGER: '直接上级' } },
      ]),
    'performance-scores': schemaOf('绩效评分', 'status', { DRAFT: '草稿', SUBMITTED: '已提交' }),
  }
  const assignments = [
    { id: 101, cycle_id: 2, employee_id: 8, scorer_user_id: 7, scorer_type: 'CALLER', weight_bps: 6000,
      center_code: 'C01', status: 'PENDING', _reference_labels: { employee_id: '张三', scorer_user_id: '李四' } },
    { id: 102, cycle_id: 2, employee_id: 8, scorer_user_id: 9, scorer_type: 'MANAGER', weight_bps: 4000,
      center_code: 'C01', status: 'SUBMITTED', _reference_labels: { employee_id: '张三', scorer_user_id: '王五' } },
    { id: 103, cycle_id: 1, employee_id: 10, scorer_user_id: 9, scorer_type: 'MANAGER', weight_bps: 10000,
      status: 'LOCKED', _reference_labels: { employee_id: '赵六', scorer_user_id: '王五' } },
  ]
  const scores = [
    { id: 201, assignment_id: 101, employee_id: 8, cycle_id: 2, business_score: 80, management_score: 85,
      total_score: 82, facts: null, veto_flag: false, status: 'DRAFT' },
    { id: 202, assignment_id: 102, employee_id: 8, cycle_id: 2, business_score: 90, management_score: 88,
      total_score: 89, facts: '完成关键交付', veto_flag: true, status: 'SUBMITTED',
      submitted_at: '2026-12-18T02:00:00Z' },
  ]
  const model = hrPerformanceScoring({
    cycles: [
      { id: 1, period: '2026-11', cycle_no: 'PC-11', status: 'OPEN' },
      { id: 2, period: '2026-12', cycle_no: 'PC-12', status: 'OPEN' },
    ],
    assignments, scores, schemaMap,
  })
  expect(model.cycleOptions.map(option => option.value)).toEqual(['2', '1'])
  expect(model.cycleId).toBe('2')
  expect(model.cycleLabel).toBe('2026-12 · PC-12')
  expect(model.cycleStatus).toBe('进行中')
  expect(model.stats.map(item => [item.label, item.value])).toEqual([
    ['评分任务', '2'], ['待评分任务', '1'], ['已提交任务', '1'], ['已锁定任务', '0'],
    ['评分单', '2'], ['草稿评分单', '1'], ['缺事实依据', '1'], ['一票否决', '1'],
  ])
  expect(model.assignments.map(row => [row.employee, row.scorer, row.scorerType, row.weight, row.status])).toEqual([
    ['张三', '李四', '调用人', '60%', '待评分'], ['张三', '王五', '直接上级', '40%', '已提交'],
  ])
  expect(model.sheets.map(row => [row.employee, row.scorer, row.businessScore, row.factsMissing, row.veto, row.submittedAt])).toEqual([
    ['张三', '李四', '80', true, '否', '—'], ['张三', '王五', '90', false, '是', '2026-12-18 10:00'],
  ])
  expect(model.sheets[0]?.facts).toBe('未填写')
  expect(model.riskNote).toContain('1 条评分单缺事实依据')
  expect(model.riskNote).toContain('1 条评分单一票否决')
  const older = hrPerformanceScoring({ cycles: [
    { id: 1, period: '2026-11', cycle_no: 'PC-11', status: 'OPEN' },
    { id: 2, period: '2026-12', cycle_no: 'PC-12', status: 'OPEN' },
  ], assignments, scores, schemaMap, cycleId: '1' })
  expect(older.assignments.map(row => row.id)).toEqual(['103'])
  expect(older.sheets).toEqual([])
  const unavailable = hrPerformanceScoring({ schemaMap })
  expect(unavailable.cycleLabel).toBe('绩效周期不可用')
  expect(unavailable.stats[0]?.value).toBe('— — —')
  expect(unavailable.riskNote).toContain('评分任务数据不可用')
  expect(unavailable.riskNote).toContain('评分单数据不可用')
})

it('月度目标与评分维度统计确认状态、关联评分单员工并标出缺证据维度', () => {
  const schemaMap = {
    'performance-goals': schemaOf('月度目标', 'status',
      { DRAFT: '草稿', SUBMITTED: '待确认', CONFIRMED: '已确认', CLOSED: '已关闭' }),
    'performance-score-dimensions': schemaOf('评分维度', 'status', {}),
    'performance-scores': schemaOf('绩效评分', 'status', { SUBMITTED: '已提交' }),
  }
  const model = hrPerformanceGoals({
    goals: [
      { id: 1, employee_id: 8, goal_title: '交付准时率', target_description: '按期交付', baseline_value: 80,
        target_value: 95, measure_unit: '%', weight_bps: 5000, evidence_requirement: '交付记录', status: 'DRAFT',
        _reference_labels: { employee_id: '张三' } },
      { id: 2, employee_id: 8, goal_title: '质量改进', target_description: '返工率下降', target_value: 2,
        weight_bps: 5000, status: 'SUBMITTED', _reference_labels: { employee_id: '张三' } },
    ],
    scores: [{ id: 201, employee_id: 8, status: 'SUBMITTED', _reference_labels: { employee_id: '张三' } }],
    dimensions: [
      { id: 301, score_id: 201, dimension_code: 'D1', dimension_name: '结果质量', score: 90, weight_bps: 6000, evidence: '验收记录' },
      { id: 302, score_id: 201, dimension_code: 'D2', dimension_name: '协作', score: 85, weight_bps: 4000, evidence: '' },
    ],
    schemaMap,
  })
  expect(model.stats.map(item => [item.label, item.value])).toEqual([
    ['月度目标', '2'], ['草稿目标', '1'], ['待确认目标', '1'], ['已确认目标', '0'], ['已关闭目标', '0'],
    ['评分维度记录', '2'], ['缺证据维度', '1'],
  ])
  expect(model.goals.map(row => [row.employee, row.goalTitle, row.target, row.weight, row.status])).toEqual([
    ['张三', '交付准时率', '95', '50%', '草稿'], ['张三', '质量改进', '2', '50%', '待确认'],
  ])
  expect(model.dimensions.map(row => [row.employee, row.dimensionName, row.weight, row.evidenceMissing, row.sheetStatus])).toEqual([
    ['张三', '结果质量', '60%', false, '已提交'], ['张三', '协作', '40%', true, '已提交'],
  ])
  expect(model.riskNote).toContain('1 个月度目标仍为草稿')
  expect(model.riskNote).toContain('1 条评分维度缺证据说明')
  const unavailable = hrPerformanceGoals({ schemaMap })
  expect(unavailable.stats[0]?.value).toBe('— — —')
  expect(unavailable.riskNote).toContain('月度目标数据不可用')
})

it('月度目标与评分维度按指定周期过滤目标与关联维度', () => {
  const schemaMap = {
    'performance-goals': schemaOf('月度目标', 'status', { DRAFT: '草稿', SUBMITTED: '待确认' }),
    'performance-score-dimensions': schemaOf('评分维度', 'status', {}),
    'performance-scores': schemaOf('绩效评分', 'status', { SUBMITTED: '已提交' }),
  }
  const goals = [
    { id: 1, cycle_id: 2, employee_id: 8, goal_title: '交付准时率', status: 'DRAFT',
      _reference_labels: { employee_id: '张三' } },
    { id: 2, cycle_id: 1, employee_id: 9, goal_title: '质量改进', status: 'SUBMITTED',
      _reference_labels: { employee_id: '李四' } },
  ]
  const scores = [
    { id: 201, cycle_id: 2, employee_id: 8, status: 'SUBMITTED', _reference_labels: { employee_id: '张三' } },
    { id: 202, cycle_id: 1, employee_id: 9, status: 'SUBMITTED', _reference_labels: { employee_id: '李四' } },
  ]
  const dimensions = [
    { id: 301, score_id: 201, dimension_code: 'D1', dimension_name: '结果质量', score: 90, weight_bps: 6000, evidence: '' },
    { id: 302, score_id: 202, dimension_code: 'D2', dimension_name: '协作', score: 85, weight_bps: 4000, evidence: '验收记录' },
  ]
  const older = hrPerformanceGoals({ goals, scores, dimensions, schemaMap, cycleId: '1' })
  expect(older.goals.map(row => [row.id, row.goalTitle, row.status])).toEqual([['2', '质量改进', '待确认']])
  expect(older.dimensions.map(row => [row.id, row.dimensionName, row.sheetStatus])).toEqual([['302', '协作', '已提交']])
  expect(older.stats.find(item => item.id === 'goals')?.value).toBe('1')
  expect(older.stats.find(item => item.id === 'dimensions')?.value).toBe('1')
})

it('改进任务与补救补发统计超期、待审批与已批准金额，并按字段展示红线', () => {
  const schemaMap = {
    'improvement-plans': schemaOf('改进计划', 'status', { ACTIVE: '进行中' }),
    'improvement-tasks': schemaOf('改进任务', 'status', { OPEN: '待开始', COMPLETED: '已完成' }),
    'performance-recoveries': schemaOf('补救补发', 'status',
      { APPROVED: '已批准', PENDING_REVIEW: '待复核', DRAFT: '草稿' }, [
        { name: 'eligibility_result', title: '认定结果', enumLabels: { ELIGIBLE: '达成', INELIGIBLE: '未达成', PENDING: '待认定' } },
      ]),
  }
  const model = hrPerformanceRecovery({
    plans: [{ id: 1, plan_no: 'IP-1', employee_id: 9, status: 'ACTIVE', _reference_labels: { employee_id: '王五' } }],
    tasks: [
      { id: 1, plan_id: 1, title: '完成复盘', task_type: 'daily', acceptance_standard: '提交复盘报告',
        due_date: '2026-12-05', status: 'OPEN', evidence_ref: null },
      { id: 2, plan_id: 1, title: '完成训练', task_type: 'daily', acceptance_standard: '通过考试',
        due_date: '2026-12-20', status: 'COMPLETED', evidence_ref: 'file-1' },
    ],
    recoveries: [
      { id: 1, recovery_no: 'RC-1', employee_id: 8, improvement_plan_id: 1, deduction_period: '2026-11',
        deduction_base_cents: 100000, annual_deduction_cap_cents: 500000, requested_amount_cents: 80000,
        approved_amount_cents: 80000, redline_flag: false, eligibility_result: 'ELIGIBLE', status: 'APPROVED',
        paid_at: '2026-12-10T02:00:00Z', _reference_labels: { employee_id: '赵六' } },
      { id: 2, recovery_no: 'RC-2', employee_id: 8, improvement_plan_id: 1, deduction_period: '2026-12',
        deduction_base_cents: 100000, annual_deduction_cap_cents: 500000, requested_amount_cents: 50000,
        approved_amount_cents: 0, redline_flag: true, eligibility_result: 'INELIGIBLE', status: 'PENDING_REVIEW',
        _reference_labels: { employee_id: '赵六' } },
    ],
    schemaMap, today: '2026-12-08',
  })
  expect(model.stats.map(item => [item.label, item.value])).toEqual([
    ['改进计划', '1'], ['改进任务', '2'], ['未完成任务', '1'], ['超期任务', '1'],
    ['补发申请', '2'], ['待复核/待审批', '1'], ['已批准/已发放', '1'],
    ['已批准金额', '800.00 元'], ['红线/认定未达成', '1'],
  ])
  expect(model.tasks.map(row => [row.planNo, row.employee, row.title, row.overdue, row.evidenceRef])).toEqual([
    ['IP-1', '王五', '完成复盘', true, '未填写'], ['IP-1', '王五', '完成训练', false, 'file-1'],
  ])
  expect(model.recoveries[0]).toMatchObject({
    recoveryNo: 'RC-1', employee: '赵六', planNo: 'IP-1', deductionBase: '1,000.00 元',
    approved: '800.00 元', eligibility: '达成', status: '已批准', paidAt: '2026-12-10 10:00',
  })
  expect(model.recoveries[1]?.redline).toBe('是')
  expect(model.riskNote).toContain('1 条改进任务超过截止日未完成')
  expect(model.riskNote).toContain('1 条补救补发触及红线或认定未达成')
  const unavailable = hrPerformanceRecovery({ schemaMap })
  expect(unavailable.stats[0]?.value).toBe('— — —')
  expect(unavailable.riskNote).toContain('改进任务数据不可用')
})

it('薪酬科目关联员工明细与批次，汇总非作废金额并标出作废和未匹配', () => {
  const schemaMap = {
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-components': schemaOf('工资科目', 'status', { CALCULATED: '已计算', ACTIVE: '有效', VOIDED: '已作废' }),
    'payroll-runs': schemaOf('工资批次', 'status', { DRAFT: '草稿' }, [{ name: 'run_no', title: '批次编号' }]),
  }
  const model = hrPayrollComponents({
    runs: [{ id: 1, period: '2026-12', run_no: 'PAY-1', status: 'DRAFT' }],
    items: [{ id: 11, run_id: 1, employee_id: 8, status: 'DRAFT', _reference_labels: { employee_id: '钱七' } }],
    components: [
      { id: 1, payroll_item_id: 11, component_code: 'BASE', component_name: '基本工资', amount_cents: 800000,
        source_type: 'BASE', source_ref: 'S-1', status: 'CALCULATED' },
      { id: 2, payroll_item_id: 99, component_code: 'BONUS', component_name: '奖金', amount_cents: 200000,
        status: 'VOIDED' },
      { id: 3, payroll_item_id: 99, component_code: 'ALLOW', component_name: '补贴', amount_cents: 10000,
        status: 'ACTIVE' },
    ],
    schemaMap,
  })
  expect(model.stats.map(item => [item.label, item.value])).toEqual([
    ['科目记录', '3'], ['有效科目', '2'], ['作废科目', '1'], ['科目金额合计', '8,100.00 元'], ['未匹配明细科目', '2'],
  ])
  expect(model.rows[0]).toMatchObject({
    componentName: '基本工资', componentCode: 'BASE', amount: '8,000.00 元', sourceType: 'BASE',
    sourceRef: 'S-1', employee: '钱七', runLabel: '2026-12 · PAY-1', status: '已计算',
  })
  expect(model.rows[1]).toMatchObject({ componentName: '奖金', employee: '—', runLabel: '—', status: '已作废' })
  expect(model.riskNote).toContain('1 条工资科目已作废')
  expect(model.riskNote).toContain('2 条工资科目未匹配到当前可见工资明细')
  const unavailable = hrPayrollComponents({ schemaMap })
  expect(unavailable.stats[0]?.value).toBe('— — —')
  expect(unavailable.riskNote).toContain('工资科目数据不可用')
})
