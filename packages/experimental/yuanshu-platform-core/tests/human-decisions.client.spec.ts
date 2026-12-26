/** 人力管理规则测试；验证月度范围、状态、缺数和身份边界，不连接后台。 */
import { humanDecisionCharts } from '../src/client/modules/human-center/decision-charts.ts'
import { expect, it } from 'vitest'
import { humanDecisionBoard } from '../src/client/modules/human-center/decision-viewmodel.ts'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'
import { assignmentDecision } from '../src/client/modules/human-center/assignment-viewmodel.ts'
import { projectInvestment } from '../src/client/modules/human-center/project-investment-viewmodel.ts'
import { payrollDecision } from '../src/client/modules/human-center/payroll-viewmodel.ts'
import type { HumanDecisionSnapshot } from '../src/client/modules/human-center/decision-model.ts'

const snapshot: HumanDecisionSnapshot = {
  people: { state: 'ready', data: [{ id: 1, employee_id: 7, status: 'REGULAR', _reference_labels: { employee_id: '人事员工甲' } }] },
  runs: { state: 'ready', data: [{ id: 1, period: '2026-12', run_type: 'MONTHLY', status: 'CONFIRMED', run_no: 'PAY-1' },
    { id: 2, period: '2026-11', run_type: 'MONTHLY', status: 'PAID' },
    { id: 3, period: '2026-12', run_type: 'YEAR_END_BONUS', status: 'PAID' }] },
  payroll: { state: 'ready', data: [{ id: 1, employee_id: 7, run_id: 1, gross_cents: 100001, status: 'LOCKED' },
    { id: 2, employee_id: 8, run_id: 1, gross_cents: 50000, status: 'DRAFT' },
    { id: 3, employee_id: 7, run_id: 2, gross_cents: 90000, status: 'LOCKED' },
    { id: 4, employee_id: 7, run_id: 3, gross_cents: 1000000, status: 'LOCKED' }] },
  projects: { state: 'ready', data: [{ code: 'P1', name: '项目甲', members: { state: 'ready', data: [
    { user_id: 7, user_name: '项目账号乙', status: 1, load_percent: 70.5 },
    { user_id: 8, user_name: '账号丙', status: 1, load_percent: 30 },
  ] }, labor: { state: 'ready', data: [
    { id: 1, user_id: 7, work_date: '2026-12-01', hours: 8, status: 'approved' },
    { id: 2, user_id: 7, work_date: '2026-11-01', hours: 16, status: 'approved' },
    { id: 3, user_id: 7, work_date: '2026-12-02', hours: 4, status: 'submitted' },
    { id: 4, user_id: 7, work_date: '2026-12-03', hours: 8, status: 'draft' },
  ] } }] }, updated: '2026-12-11T00:00:00Z',
}
it('工资按月份和月度批次关联，草稿不进入已复核金额，年终奖不混入', () => {
  const result = payrollDecision(snapshot, '2026-12')
  expect(result.gross).toBe(150001)
  expect(result.reviewed).toBe(100001)
  expect(result.staff).toBe(2)
  expect(result.rows).toHaveLength(1)
  expect(result.rows[0]?.cells.pending).toBe(1)
})
it('部分工资无金额不展示部分合计，也不把缺数解释为零', () => {
  const result = payrollDecision({ ...snapshot, payroll: { state: 'ready', data: [
    { id: 1, run_id: 1, employee_id: 7, gross_cents: null, status: 'LOCKED' },
  ] } }, '2026-12')
  expect(result.gross).toBeUndefined()
  expect(result.reviewed).toBeUndefined()
})
it('项目分配和工时月份分开，已提交与已批准分开，员工编号不用于关联账号', () => {
  const result = humanDecisionBoard(humanBoard(undefined), snapshot, '2026-12')
  expect(result.assignments.find(row => row.key === '7')?.cells).toMatchObject({ name: '项目账号乙', hours: 8, pending: 4, load: 70.5 })
  expect(result.people[0]?.cells.name).toBe('人事员工甲')
  expect(result.issues[0]?.fact).toContain('1 名')
  expect(result.report).toContain('应填工时规则')
  expect(result.report).not.toContain('项目账号乙')
})
it('人员投入与负荷汇总覆盖项目账号、超配、未见工时与已核实成本，缺失快照不编造', () => {
  const board = humanDecisionBoard(humanBoard(undefined), snapshot, '2026-12')
  expect(board.peopleInvestment).toMatchObject({
    accounts: 2, overloaded: 0, idle: 1, hours: 8, cost: undefined, costProjects: 0, totalProjects: 1,
  })
  const none = humanDecisionBoard(humanBoard(undefined), undefined, '2026-12')
  expect(none.peopleInvestment).toMatchObject({
    accounts: undefined, overloaded: undefined, idle: undefined, hours: undefined, cost: undefined,
  })
})

it('项目不可读时不判定零工时或无投入', () => {
  const result = assignmentDecision({ state: 'ready', data: [{ code: 'P2', name: '项目乙',
    members: { state: 'ready', data: [{ user_id: 7, status: 1, load_percent: 50 }] }, labor: { state: 'denied' } }] }, '2026-12')
  expect(result.hours).toBeUndefined()
  expect(result.absent).toBeUndefined()
  expect(result.rows[0]?.cells.issue).toBe('数据不完整，待核实')
})
it('空白工时和未知状态不算作已批准，不能因此认定人员无投入', () => {
  const result = assignmentDecision({ state: 'ready', data: [{ code: 'P', name: '项目',
    members: { state: 'ready', data: [] }, labor: { state: 'ready', data: [
      { user_id: 7, work_date: '2026-12-01', hours: '', status: 'approved' },
    ] } }] }, '2026-12')
  expect(result.hours).toBeUndefined()
  expect(result.absent).toBeUndefined()
})

it('项目成本只累计本月已批准记录，使用元金额且不把缺失成本算作零', () => {
  const read = { state: 'ready', data: [{ code: 'P', name: '项目', members: { state: 'ready', data: [] },
    labor: { state: 'ready', data: [
      { user_id: 1, work_date: '2026-12-01', hours: 8, status: 'approved', cost_amount: '123.45' },
      { user_id: 1, work_date: '2026-12-02', hours: 4, status: 'submitted', cost_amount: '100.00' },
      { user_id: 1, work_date: '2026-11-02', hours: 4, status: 'approved', cost_amount: '100.00' },
    ] } }] } as const
  expect(projectInvestment(read, '2026-12')[0]?.cells).toMatchObject({ people: 1, hours: 8, cost: 123.45 })
  expect(projectInvestment(read, '2027-01')[0]?.cells.cost).toBeUndefined()
})
it('未知成员有效状态不能推断当前人员无投入，分配小数和超额保持真实值', () => {
  const result = assignmentDecision({ state: 'ready', data: [{ code: 'P', name: '项目',
    members: { state: 'ready', data: [{ user_id: 7, status: 1, load_percent: 100.5 }, { user_id: 8, status: null }] },
    labor: { state: 'ready', data: [] } }] }, '2026-12')
  expect(result.absent).toBeUndefined()
  expect(result.rows[0]?.cells.load).toBeUndefined()
  expect(result.rows[0]?.cells.issue).toBe('数据不完整，待核实')
})

it('人力图表分开工时与比例，缺失成本不画成零，岗位按人数汇总', () => {
  const charts = humanDecisionCharts(humanDecisionBoard(humanBoard(undefined), snapshot, '2026-12'))
  expect(charts[0]?.[0]?.spec).toMatchObject({ kind: 'bar', unit: '小时' })
  expect(charts[0]?.[1]?.spec).toMatchObject({ unit: '%' })
  expect(charts[1]?.[1]?.spec).toBeUndefined()
  expect(charts[2]).toHaveLength(1)
  expect(charts[2]?.[0]?.title).toBe('关键岗位人员分布')
  expect(charts[2]?.[0]?.spec).toMatchObject({ data: { labels: ['岗位标记待核实'], series: [{ values: [1] }] } })
})

it('半年与全年累计批准工时及月度工资，仍排除年终奖并去重员工', () => {
  const half = humanDecisionBoard(humanBoard(undefined), snapshot, '2026-12', 'half-year')
  expect(half.assignments.find(row => row.key === '7')?.cells.hours).toBe(24)
  expect(half.payroll).toHaveLength(2)
  expect(half.payroll.map(row => row.cells.period)).toEqual(['2026-12', '2026-11'])
  expect(half.metrics.find(row => row.label === '已登记应发工资')?.value).toBe('2,400.01')
  expect(half.metrics.find(row => row.label === '工资覆盖员工')?.value).toBe('2')
  expect(humanDecisionBoard(humanBoard(undefined), snapshot, '2026-01', 'half-year').payroll).toHaveLength(0)
  expect(humanDecisionBoard(humanBoard(undefined), snapshot, '2026-01', 'year').assignments.find(row => row.key === '7')?.cells.hours).toBe(24)
})
