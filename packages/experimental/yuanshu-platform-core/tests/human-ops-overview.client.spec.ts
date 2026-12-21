/** 人力运营总览视图模型：验证指标、图表、关注项与资源入口只使用真实数据。 */
import { expect, it } from 'vitest'
import { humanDecisionBoard } from '../src/client/modules/human-center/decision-viewmodel.ts'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'
import { humanCrossDomainIssues, humanOpsCharts, humanOpsFocuses, humanOpsKpis, humanOpsShortcuts }
  from '../src/client/modules/human-center/home-ops-viewmodel.ts'

const overview = {
  stages: [{ status: 'PROBATION', count: 7 }, { status: 'REGULAR', count: 33 }, { status: 'PENDING_ONBOARD', count: 2 }],
  metrics: { 'departures-month': 1, 'probation-due-month': 1, 'probation-overdue': 3,
    'contract-due-60': 2, 'changes-month': 4 },
  lifecycle: {
    recent_hires: 10, probation_losses: 1,
    tenure: [{ status: 'under-1', count: 20 }, { status: '1-3', count: 20 }],
    events: [
      { id: 1, employee_id: 101, status: 'REGULAR', event_date: '2026-12-02 10:00' },
      { id: 2, employee_id: 102, status: 'REGULAR', event_date: '2026-12-15 10:00' },
    ],
  },
}

it('顶部指标只来自生命周期概览并保留缺数占位', () => {
  const kpis = humanOpsKpis(humanBoard(overview))
  expect(kpis.map(kpi => kpi.label)).toEqual([
    '全部在职', '待入职', '试用期', '正式在职', '变动中', '离职办理中', '本月离职', '本月异动',
  ])
  expect(kpis.find(kpi => kpi.id === 'headcount')?.value).toBe('40')
  expect(kpis.find(kpi => kpi.id === 'departures-month')?.value).toBe('1')
  const empty = humanOpsKpis(humanBoard(undefined))
  expect(empty.every(kpi => kpi.value === undefined)).toBe(true)
  expect(empty.every(kpi => kpi.missingNote.includes('来源：员工生命周期概览'))).toBe(true)
})

it('用工关注排除顶部已展示指标并补充试用期流失率', () => {
  const focuses = humanOpsFocuses(humanBoard(overview))
  expect(focuses.map(focus => focus.label)).toEqual([
    '试用期评估逾期', '合同 60 天内到期', '本月待转正', '试用期流失率',
  ])
  expect(focuses.find(focus => focus.key === 'probation-loss')?.value).toBe('10.0%')
  const empty = humanOpsFocuses(humanBoard(undefined))
  expect(empty.every(focus => focus.pending)).toBe(true)
})

it('四张图表只在数据就绪时生成，单据统计部分缺失时不绘图', () => {
  const records = [
    { label: '候选人', total: 4, state: 'ready' as const },
    { label: '录用单', total: 2, state: 'ready' as const },
    { label: '入职任务', total: 3, state: 'ready' as const },
    { label: '劳动合同', total: 2, state: 'ready' as const },
    { label: '绩效结果', total: 5, state: 'ready' as const },
    { label: '培训记录', total: 1, state: 'ready' as const },
    { label: '工资批次', total: 2, state: 'ready' as const },
    { label: '离职单', total: 1, state: 'ready' as const },
  ]
  const charts = humanOpsCharts(humanBoard(overview), records)
  expect(charts.map(chart => chart.spec?.kind)).toEqual(['donut', 'bar', 'line', 'bar'])
  expect(charts[0]?.spec).toMatchObject({ kind: 'donut', title: '在职人员结构' })
  expect(charts[1]?.spec).toMatchObject({ kind: 'bar', title: '司龄分布' })
  expect(charts[2]?.spec).toMatchObject({ kind: 'line', title: '近期人员变更趋势' })
  expect(charts[3]?.spec).toMatchObject({ kind: 'bar', title: '人力业务单据分布',
    data: { labels: ['候选人', '录用单', '入职任务', '劳动合同', '绩效结果', '培训记录', '工资批次', '离职单'] } })
  const empty = humanOpsCharts(humanBoard(undefined), [])
  expect(empty.every(chart => chart.spec === undefined)).toBe(true)
  const partial = humanOpsCharts(humanBoard(overview), [{ label: '候选人', total: undefined, state: 'denied' }])
  expect(partial[3]?.spec).toBeUndefined()
})

it('跨业务域关注只保留项目工时与工资核算问题，不重复生命周期关注', () => {
  const board = humanBoard(overview)
  const decision = humanDecisionBoard(board, undefined, '2026-12')
  expect(humanCrossDomainIssues(decision).map(issue => issue.key)).toEqual(['labor', 'payroll'])
  expect(humanCrossDomainIssues(undefined)).toEqual([])
})

it('资源入口展示真实总数并区分权限、失败、加载与缺数状态', () => {
  const shortcuts = humanOpsShortcuts([
    { label: '候选人', total: 4, state: 'ready' },
    { label: '录用单', total: undefined, state: 'denied' },
    { label: '入职任务', total: undefined, state: 'failure' },
    { label: '劳动合同', total: undefined, state: 'ready' },
  ])
  expect(shortcuts).toHaveLength(8)
  expect(shortcuts.find(item => item.id === 'candidates')?.count).toBe('4 条')
  expect(shortcuts.find(item => item.id === 'offers')?.count).toBe('权限受限')
  expect(shortcuts.find(item => item.id === 'onboarding-tasks')?.count).toBe('读取失败')
  expect(shortcuts.find(item => item.id === 'contracts')?.count).toBe('— — —')
  expect(shortcuts.find(item => item.id === 'training-records')?.count).toBe('正在读取…')
})
