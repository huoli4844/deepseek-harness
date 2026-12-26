/** 绩效与薪酬运行总览视图模型测试：周期节点、风险核对、发薪前检查与缺失数据占位。 */
import { expect, it } from 'vitest'
import { hrPerformanceOverview } from '../src/client/modules/human-center/hr-performance-overview-viewmodel.ts'
import { hrPayrollOverview } from '../src/client/modules/human-center/hr-payroll-overview-viewmodel.ts'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>,
  fields: readonly { name: string; title: string; enumLabels?: Readonly<Record<string, string>> }[] = []): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: fields.map(field => ({ ...field, type: 'string', widget: 'input', enumLabels: field.enumLabels ?? {} })),
  }
}

it('绩效总览按当前周期日期计算节点并统计结果、申诉与改进风险', () => {
  const schemaMap = {
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
    'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿', CONFIRMED: '已确认' }),
    'performance-appeals': schemaOf('绩效申诉', 'status', { SUBMITTED: '已提交' }),
    'improvement-plans': schemaOf('改进计划', 'status', { DRAFT: '草稿' }),
  }
  const model = hrPerformanceOverview({
    cycles: [{
      id: 2, period: '2026-12', cycle_no: 'PC-2', status: 'OPEN',
      target_due_date: '2026-12-05', scoring_start_date: '2026-12-06', scoring_end_date: '2026-12-10',
      calibration_end_date: '2026-12-12', feedback_end_date: '2026-12-15',
      caller_score_weight_bps: 6000, manager_score_weight_bps: 4000,
    }],
    results: [
      { id: 1, cycle_id: 2, status: 'DRAFT', coefficient: null, spread_warning: true, veto_flag: false },
      { id: 2, cycle_id: 2, status: 'CONFIRMED', coefficient: 1.0, calibration_reason: '校准' },
      { id: 3, cycle_id: 2, status: 'CONFIRMED', coefficient: 1.2, veto_flag: true },
      { id: 4, cycle_id: 1, status: 'DRAFT', coefficient: null },
    ],
    appeals: [
      { id: 1, decision: '', decided_at: null }, { id: 2, decision: '维持', decided_at: '2026-12-18T02:00:00Z' },
    ],
    plans: [
      { id: 1, acknowledged_at: '2026-12-10T02:00:00Z', evaluated_at: null },
      { id: 2, acknowledged_at: '2026-12-10T02:00:00Z', evaluated_at: '2026-12-20T02:00:00Z' },
    ],
    schemaMap,
    counts: [{ resource: 'training-records', total: 4, state: 'ready' }],
    today: '2026-12-08',
  })
  expect(model.cycleTitle).toBe('PC-2 · 2026-12')
  expect(model.cycleStatus).toBe('进行中')
  expect(model.kpis.map(kpi => [kpi.label, kpi.value])).toEqual([
    ['当前周期', '2026-12'], ['绩效结果', '3'], ['未确认结果', '1'], ['缺绩效系数', '1'],
    ['改档记录', '1'], ['评分差异预警', '1'], ['一票否决', '1'], ['绩效申诉', '2'], ['培训记录', '4'],
  ])
  expect(model.stages.map(stage => [stage.id, stage.stateLabel, stage.remaining])).toEqual([
    ['target', '已过截止', '已过 3 天'], ['scoring', '进行中', '剩余 2 天'],
    ['calibration', '进行中', '剩余 4 天'], ['feedback', '进行中', '剩余 7 天'],
  ])
  expect(model.rules[0]).toBe('评分权重：调用人 60% · 直接上级 40%（来源：绩效周期字段）')
  expect(model.risks.map(risk => risk.key)).toEqual([
    'unconfirmed', 'missing-coefficient', 'spread-warning', 'veto', 'appeals', 'plans',
  ])
  expect(model.risks.find(risk => risk.key === 'appeals')?.value).toBe('1 项')
  expect(model.todos.map(item => item.type)).toEqual([
    '一票否决', '评分差异预警', '缺绩效系数', '结果待确认', '绩效申诉待处理', '改进计划待处理',
  ])
  expect(model.todos.find(item => item.type === '绩效申诉待处理')?.resource).toBe('performance-appeals')
  expect(model.pending.every(item => item.note.includes('暂无正式接口'))).toBe(true)
})

it('绩效待办清单按员工与单据定位，排除已办结申诉与改进计划', () => {
  const schemaMap = {
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
    'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿', CONFIRMED: '已确认' }),
    'performance-appeals': schemaOf('绩效申诉', 'status', { SUBMITTED: '已提交', ACCEPTED: '已受理' }),
    'improvement-plans': schemaOf('改进计划', 'status', { ACTIVE: '进行中', CLOSED: '已关闭' }),
  }
  const model = hrPerformanceOverview({
    cycles: [{ id: 2, period: '2026-12', cycle_no: 'PC-2', status: 'OPEN' }],
    results: [{ id: 1, cycle_id: 2, employee_id: 7, status: 'CONFIRMED', coefficient: 1.0, veto_flag: true,
      _reference_labels: { employee_id: '张三' } }],
    appeals: [
      { id: 11, employee_id: 7, appeal_no: 'AP-1', status: 'SUBMITTED', reason: '评分依据不充分',
        _reference_labels: { employee_id: '张三' } },
      { id: 12, employee_id: 8, appeal_no: 'AP-2', status: 'ACCEPTED' },
    ],
    plans: [
      { id: 21, employee_id: 7, plan_no: 'IP-1', status: 'ACTIVE', start_date: '2026-12-01', end_date: '2027-01-31',
        _reference_labels: { employee_id: '张三' } },
      { id: 22, employee_id: 8, plan_no: 'IP-2', status: 'CLOSED' },
    ],
    schemaMap,
    today: '2026-12-08',
  })
  expect(model.todos.map(item => item.type)).toEqual(['一票否决', '绩效申诉待处理', '改进计划待处理'])
  expect(model.todos[0]?.target).toBe('张三')
  expect(model.todos[1]).toMatchObject({ keyword: 'AP-1', resource: 'performance-appeals' })
  expect(model.todos[1]?.detail).toContain('AP-1')
  expect(model.todos[1]?.detail).toContain('评分依据不充分')
  expect(model.todos[2]).toMatchObject({ keyword: 'IP-1', resource: 'improvement-plans' })
  expect(model.todos[2]?.detail).toContain('2026-12-01 至 2027-01-31')
})

it('绩效周期缺少日期与数据块不可用时显示日期占位与占位数值', () => {
  const schemaMap = {
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
    'performance-results': schemaOf('绩效结果', 'status', {}),
  }
  const noDates = hrPerformanceOverview({
    cycles: [{ id: 1, period: '2026-12', cycle_no: 'PC-1', status: 'OPEN' }],
    results: [], schemaMap, today: '2026-12-08',
  })
  expect(noDates.stages.every(stage => stage.stateLabel === '日期未登记' && stage.remaining === '— — —')).toBe(true)
  expect(noDates.kpis.find(kpi => kpi.id === 'missing-coefficient')?.value).toBe('0')
  const unavailable = hrPerformanceOverview({ schemaMap, today: '2026-12-08' })
  expect(unavailable.hasCycle).toBe(false)
  expect(unavailable.cycleTitle).toBe('暂无绩效周期')
  expect(unavailable.kpis.find(kpi => kpi.id === 'cycle')?.value).toBe('— — —')
  expect(unavailable.kpis.find(kpi => kpi.id === 'results')?.value).toBe('— — —')
  expect(unavailable.kpis.find(kpi => kpi.id === 'appeals')?.value).toBe('— — —')
  expect(unavailable.stages).toEqual([])
  expect(unavailable.riskNote).toContain('绩效结果数据不可用')
  expect(unavailable.todos).toEqual([])
  expect(unavailable.todoNote).toContain('不可用')
})

it('绩效总览按指定周期筛选结果并统计风险，未知周期回退最新周期', () => {
  const schemaMap = {
    'performance-cycles': schemaOf('绩效周期', 'status', { OPEN: '进行中' }),
    'performance-results': schemaOf('绩效结果', 'status', { DRAFT: '草稿', CONFIRMED: '已确认' }),
  }
  const cycles = [
    { id: 1, period: '2026-11', cycle_no: 'PC-11', status: 'OPEN' },
    { id: 2, period: '2026-12', cycle_no: 'PC-12', status: 'OPEN' },
  ]
  const results = [
    { id: 1, cycle_id: 2, status: 'DRAFT', coefficient: null, spread_warning: true },
    { id: 2, cycle_id: 2, status: 'CONFIRMED', coefficient: 1.2 },
    { id: 3, cycle_id: 1, status: 'CONFIRMED', coefficient: 1.0 },
  ]
  const older = hrPerformanceOverview({ cycles, results, schemaMap, today: '2026-12-08', cycleId: '1' })
  expect(older.cycleId).toBe('1')
  expect(older.cycleTitle).toBe('PC-11 · 2026-11')
  expect(older.kpis.find(kpi => kpi.id === 'cycle')?.value).toBe('2026-11')
  expect(older.kpis.find(kpi => kpi.id === 'results')?.value).toBe('1')
  expect(older.kpis.find(kpi => kpi.id === 'unconfirmed')?.value).toBe('0')
  expect(older.risks).toEqual([])
  const fallback = hrPerformanceOverview({ cycles, results, schemaMap, today: '2026-12-08', cycleId: '999' })
  expect(fallback.cycleId).toBe('2')
  expect(fallback.kpis.find(kpi => kpi.id === 'results')?.value).toBe('2')
  expect(fallback.risks.map(risk => risk.key)).toEqual(['unconfirmed', 'missing-coefficient', 'spread-warning'])
})

it('薪酬总览按指定周期选择最新批次并核对对应明细', () => {
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { DRAFT: '草稿', CONFIRMED: '已确认' }),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-variance-tasks': schemaOf('工资差异处理', 'status', {}),
  }
  const runs = [
    { id: 1, period: '2026-12', run_no: 'PAY-1', status: 'DRAFT' },
    { id: 2, period: '2026-11', run_no: 'PAY-11', status: 'CONFIRMED' },
    { id: 3, period: '2026-12', run_no: 'PAY-2', status: 'DRAFT' },
  ]
  const items = [
    { id: 11, run_id: 2, coefficient: null, gross_cents: 100000, variance_cents: 0 },
    { id: 12, run_id: 3, coefficient: 1.0, gross_cents: 200000, variance_cents: 0 },
  ]
  const older = hrPayrollOverview({ runs, items, tasks: [], schemaMap, today: '2026-12-08', period: '2026-11' })
  expect(older.runTitle).toBe('2026-11 · PAY-11')
  expect(older.kpis.find(kpi => kpi.id === 'run')?.value).toBe('2026-11')
  expect(older.kpis.find(kpi => kpi.id === 'items')?.value).toBe('1')
  expect(older.risks.map(risk => risk.key)).toEqual(['coefficient'])
  expect(older.todos.map(item => item.type)).toEqual(['缺绩效系数'])
  expect(older.todos[0]).toMatchObject({ resource: 'payroll-items', actionLabel: '查看明细' })
  const current = hrPayrollOverview({ runs, items, tasks: [], schemaMap, today: '2026-12-08', period: '2026-12' })
  expect(current.runTitle).toBe('2026-12 · PAY-2')
  expect(current.kpis.find(kpi => kpi.id === 'items')?.value).toBe('1')
  expect(current.risks).toEqual([])
})

it('薪酬总览按批次核对缺系数、缺应发、差额与超期差异任务', () => {
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { PENDING_CONFIRM: '待确认' }, [
      { name: 'variance_review_status', title: '差异复核状态', enumLabels: { PENDING: '待复核' } },
    ]),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-variance-tasks': schemaOf('工资差异处理', 'status', { pending: '待处理', completed: '已完成' }),
  }
  const model = hrPayrollOverview({
    runs: [{
      id: 1, period: '2026-12', run_no: 'PAY-1', status: 'PENDING_CONFIRM', variance_review_status: 'PENDING',
      reviewed_at: '2026-12-18T02:00:00Z', confirmed_at: null, delivered_at: null, paid_at: null,
    }],
    items: [
      { id: 11, run_id: 1, employee_id: 8, coefficient: null, gross_cents: 100000, variance_cents: 0 },
      { id: 12, run_id: 1, employee_id: 9, coefficient: 1.2, gross_cents: null, variance_cents: 500 },
      { id: 13, run_id: 2, employee_id: 10, coefficient: 1.0, gross_cents: 120000, variance_cents: 0 },
    ],
    tasks: [
      { id: 3, payroll_item_id: 12, status: 'pending', deadline: '2026-12-05T10:00:00Z' },
      { id: 4, payroll_item_id: 11, status: 'completed', deadline: '2026-12-20T10:00:00Z' },
    ],
    schemaMap, today: '2026-12-08',
  })
  expect(model.runTitle).toBe('2026-12 · PAY-1')
  expect(model.runStatus).toBe('待确认')
  expect(model.checks.map(check => [check.id, check.state])).toEqual([
    ['items', 'ok'], ['coefficient', 'warn'], ['gross', 'warn'], ['variance', 'warn'], ['tasks', 'warn'],
  ])
  expect(model.kpis.map(kpi => [kpi.label, kpi.value])).toEqual([
    ['当前批次', '2026-12'], ['计薪人数', '2'], ['已登记应发合计', '— — —'],
    ['缺绩效系数', '1'], ['缺应发金额', '1'], ['非零差额', '1'], ['待处理差异任务', '1'],
  ])
  expect(model.milestones.map(item => [item.id, item.value, item.done])).toEqual([
    ['reviewed', '2026-12-18 10:00', true], ['confirmed', '未登记', false],
    ['delivered', '未登记', false], ['paid', '未登记', false],
  ])
  expect(model.risks.map(risk => risk.key)).toEqual(['coefficient', 'gross', 'variance', 'tasks'])
  expect(model.risks.find(risk => risk.key === 'tasks')?.note).toBe('其中 1 条已超过任务截止日。')
  expect(model.todos.map(item => item.type)).toEqual(['缺绩效系数', '缺应发金额', '非零差额', '差异任务待处理'])
  expect(model.todos[2]?.detail).toContain('5.00 元')
  expect(model.todos[3]).toMatchObject({ resource: 'payroll-variance-tasks', target: '员工 #9' })
  expect(model.todos[3]?.detail).toContain('已超期')
  expect(model.rules[0]).toBe('差异复核状态：待复核（来源：工资批次字段）')
  expect(model.pending.map(item => item.id)).toEqual(['payday', 'approval-bank', 'social-tax-benefit'])
})

it('薪酬批次并无未关闭风险且明细完整时汇总应发金额；全部不可用时显示占位', () => {
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { DRAFT: '草稿' }),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-variance-tasks': schemaOf('工资差异处理', 'status', {}),
  }
  const complete = hrPayrollOverview({
    runs: [{ id: 1, period: '2026-12', run_no: 'PAY-1', status: 'DRAFT' }],
    items: [
      { id: 1, run_id: 1, coefficient: 1.0, gross_cents: 100000, variance_cents: 0 },
      { id: 2, run_id: 1, coefficient: 1.2, gross_cents: 200000, variance_cents: 0 },
    ],
    tasks: [], schemaMap, today: '2026-12-08',
  })
  expect(complete.kpis.find(kpi => kpi.id === 'gross')?.value).toBe('3,000.00 元')
  expect(complete.risks).toEqual([])
  expect(complete.riskNote).toBe('当前批次未发现缺绩效系数、缺应发金额、非零差额或待处理差异任务。')
  const unavailable = hrPayrollOverview({ schemaMap, today: '2026-12-08' })
  expect(unavailable.hasRun).toBe(false)
  expect(unavailable.checks).toEqual([])
  expect(unavailable.milestones).toEqual([])
  expect(unavailable.kpis.find(kpi => kpi.id === 'run')?.value).toBe('— — —')
  expect(unavailable.kpis.find(kpi => kpi.id === 'run')?.note).toBe('工资批次读取失败或权限受限')
  expect(unavailable.riskNote).toBe('暂无工资批次，无法判断发薪前风险。')
})
