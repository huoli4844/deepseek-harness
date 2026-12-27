// @vitest-environment jsdom
/** 人力工作台首页：异常池、头部汇总与节点日历只使用真实字段并支持下钻。 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { HumanDecisionSnapshot } from '../src/client/modules/human-center/decision-model.ts'
import { humanDecisionBoard } from '../src/client/modules/human-center/decision-viewmodel.ts'
import { HrExceptionPool } from '../src/client/modules/human-center/HrExceptionPool.tsx'
import { HrNodeCalendar } from '../src/client/modules/human-center/HrNodeCalendar.tsx'
import { HrPeopleInvestmentPanel } from '../src/client/modules/human-center/HrPeopleInvestmentPanel.tsx'
import { HomeMineView } from '../src/client/modules/human-center/HomeMineView.tsx'
import { hrNodeCalendarModel } from '../src/client/modules/human-center/hr-node-calendar-viewmodel.ts'
import { beijingDateText, humanExceptionPool, peopleInvestmentKpis, workbenchDateLabel, workbenchIdentityLabel,
  workbenchSummaryText } from '../src/client/modules/human-center/hr-workbench-viewmodel.ts'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

function schema(status: readonly string[]): HrResourceSchema {
  return { title: '', description: '', statusField: 'status', states: status,
    statusLabels: Object.fromEntries(status.map(value => [value, value])), fields: [] }
}

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  contracts: schema(['SIGNED', 'PENDING_SIGN', 'TERMINATED']),
  'probation-reviews': schema(['PENDING', 'PASSED']),
  'onboarding-tasks': schema(['OPEN', 'COMPLETED']),
  interviews: schema(['SCHEDULED', 'COMPLETED']),
  offboardings: schema(['PENDING', 'CLOSED']),
  offers: schema(['PENDING_APPROVAL', 'APPROVED', 'CLOSED']),
}

afterEach(cleanup)

it('异常池把生命周期指标标为需跟进、正常或待抓样', () => {
  const board = humanBoard({
    stages: [{ status: 'PROBATION', count: 1 }],
    metrics: { 'probation-overdue': 3, 'contract-due-60': 0 },
    lifecycle: { recent_hires: 10, probation_losses: 1 },
  })
  const pool = humanExceptionPool(board)
  expect(pool.map(item => item.label)).toEqual(['试用期评估逾期', '合同 60 天内到期', '本月待转正', '试用期流失率'])
  expect(pool[0]).toMatchObject({ state: 'warn', stateLabel: '需跟进' })
  expect(pool[1]).toMatchObject({ state: 'ok', stateLabel: '正常' })
  expect(pool[2]).toMatchObject({ state: 'pending', stateLabel: '待抓样', value: '— — —' })
  expect(humanExceptionPool(humanBoard(undefined)).every(item => item.state === 'pending')).toBe(true)
})

it('异常池渲染表格并在点击查看时跳转到对应资源', () => {
  const board = humanBoard({ metrics: { 'probation-overdue': 3 } })
  const onOpen = vi.fn()
  render(<HrExceptionPool items={humanExceptionPool(board)} onOpen={onOpen} />)
  const pool = screen.getByRole('region', { name: '异常池' })
  expect(within(pool).getByText('3 人')).toBeTruthy()
  fireEvent.click(within(pool).getByRole('button', { name: '查看试用期评估逾期' }))
  expect(onOpen).toHaveBeenCalledWith('employee', 'probation-reviews')
})

it('头部日期与待办汇总文案按真实数量和读取状态生成', () => {
  expect(beijingDateText(new Date('2026-12-24T16:30:00Z'))).toBe('2026-12-25')
  expect(workbenchDateLabel('2026-12-25')).toBe('2026 年 12 月 25 日 星期五')
  expect(workbenchSummaryText({ loaded: true, pending: false, total: 9, overdue: 3 }))
    .toBe('有效待办 9 项，其中已超期 3 项')
  expect(workbenchSummaryText({ loaded: true, pending: false, total: 9, overdue: 0 }))
    .toBe('有效待办 9 项')
  expect(workbenchSummaryText({ loaded: false, pending: true, total: 0, overdue: 0 })).toBe('正在读取待处理事项…')
  expect(workbenchSummaryText({ loaded: false, pending: false, total: 0, overdue: 0 })).toContain('读取失败')
  expect(workbenchSummaryText({ loaded: true, pending: false, total: 9, overdue: 3, mine: 2, publicCount: 7 }))
    .toBe('有效待办 9 项，其中已超期 3 项；我的待办 2 项，岗位公共待办 7 项')
  expect(workbenchSummaryText({ loaded: true, pending: false, total: 5, overdue: 1, todayDue: 2 }))
    .toBe('有效待办 5 项，其中已超期 1 项，今日到期 2 项')
  expect(workbenchSummaryText({ loaded: true, pending: false, total: 5, overdue: 1, failed: 2 }))
    .toBe('有效待办 5 项，其中已超期 1 项，有 2 个队列读取失败')
  expect(workbenchSummaryText({ loaded: true, pending: false, total: 0, overdue: 0, mine: 0, publicCount: 0, history: 57 }))
    .toBe('有效待办 0 项；我的待办 0 项，岗位公共待办 0 项；历史积压 57 项待清理')
  expect(workbenchIdentityLabel({ state: 'ready', userId: 7, permissions: null })).toBe('当前员工 · #7')
  expect(workbenchIdentityLabel({ state: 'ready', userId: 7, permissions: null },
    { id: 7, name: '孙宇', roles: ['管理层', 'HRBP'], departmentId: 1 })).toBe('孙宇 · 管理层 / HRBP')
  expect(workbenchIdentityLabel({ state: 'ready', userId: 7, permissions: null },
    { id: 7, name: '孙宇', roles: [], departmentId: 1 })).toBe('孙宇')
  expect(workbenchIdentityLabel({ state: 'loading' })).toBe('正在识别当前员工…')
  expect(workbenchIdentityLabel({ state: 'denied' })).toBe('员工身份权限受限')
  expect(workbenchIdentityLabel({ state: 'failure' })).toBe('员工身份读取失败')
})

const rows = {
  contracts: [
    { id: 1, contract_no: 'HT-1', status: 'SIGNED', end_date: '2026-12-30', _reference_labels: { employee_id: '张三' } },
    { id: 2, contract_no: 'HT-2', status: 'TERMINATED', end_date: '2026-12-30', _reference_labels: { employee_id: '李四' } },
    { id: 3, contract_no: 'HT-3', status: 'SIGNED', end_date: '2027-02-01', _reference_labels: { employee_id: '王五' } },
  ],
  'probation-reviews': [
    { id: 4, review_no: 'SY-1', status: 'PENDING', due_date: '2027-01-05', _reference_labels: { employee_id: '赵六' } },
  ],
  'onboarding-tasks': [
    { id: 5, task_no: 'OB-1', status: 'OPEN', due_date: '2026-12-26', _reference_labels: { candidate_id: '孙七' } },
  ],
  interviews: [
    { id: 6, interview_no: 'ITV-1', status: 'SCHEDULED', scheduled_at: '2026-12-28T10:00:00+08:00',
      _reference_labels: { application_id: '周八' } },
    { id: 7, interview_no: 'ITV-2', status: 'COMPLETED', scheduled_at: '2026-12-28T10:00:00+08:00' },
  ],
  offboardings: [
    { id: 8, offboarding_no: 'OFF-1', status: 'PENDING', last_work_date: '2026-12-20', _reference_labels: { employee_id: '钱九' } },
  ],
  offers: [
    { id: 9, offer_no: 'OF-1', status: 'PENDING_APPROVAL', planned_start_date: '2027-01-10',
      _reference_labels: { candidate_id: '吴十' } },
  ],
}

it('节点日历只收集未来 30 天内未关闭的节点并按日期排序', () => {
  const events = hrNodeCalendarModel({ rows, schemaMap, today: '2026-12-24' }).events
  expect(events.map(event => `${event.date}:${event.kind}`)).toEqual([
    '2026-12-26:onboarding', '2026-12-28:interview', '2026-12-30:contract',
    '2027-01-05:probation', '2027-01-10:offer',
  ])
  expect(events[0]?.title).toBe('孙七')
  expect(events[2]?.title).toBe('张三')
  const model = hrNodeCalendarModel({ rows, schemaMap, today: '2026-12-24' })
  expect(model.total).toBe(5)
  expect(model.rangeLabel).toBe('12-24 至 01-23')
  expect(model.weeks.every(week => week.length === 7)).toBe(true)
  expect(model.weeks.flat().some(day => day.isToday && day.date === '2026-12-24')).toBe(true)
  expect(hrNodeCalendarModel({ rows: {}, schemaMap, today: '2026-12-24' }).events).toEqual([])
})

it('节点日历渲染网格与节点清单，点击节点进入对应单据台账', () => {
  const model = hrNodeCalendarModel({ rows, schemaMap, today: '2026-12-24' })
  const onOpenRecord = vi.fn()
  render(<HrNodeCalendar model={model} pending={false} readyResources={6} onOpenRecord={onOpenRecord} />)
  const calendar = screen.getByRole('region', { name: '节点日历' })
  expect(within(calendar).getByText('共 5 个节点')).toBeTruthy()
  fireEvent.click(within(calendar).getByRole('button', { name: '查看节点 张三' }))
  expect(onOpenRecord).toHaveBeenCalledWith('contracts', 'HT-1')
  fireEvent.click(within(calendar).getByRole('button', { name: /合同到期 张三/u }))
  expect(onOpenRecord).toHaveBeenCalledTimes(2)
})

it('节点日历在无节点或读取失败时给出空态提示', () => {
  const empty = hrNodeCalendarModel({ rows: {}, schemaMap, today: '2026-12-24' })
  const { rerender } = render(<HrNodeCalendar model={empty} pending={false} readyResources={6} />)
  expect(screen.getByText('未来 30 天内暂无关键节点。可切换更大范围查看后续节点。')).toBeTruthy()
  expect(screen.queryByRole('grid', { name: '未来 30 天节点日历' })).toBeNull()
  rerender(<HrNodeCalendar model={empty} pending={false} readyResources={0} />)
  expect(screen.getByText('节点日历读取失败，请稍后重试。')).toBeTruthy()
  rerender(<HrNodeCalendar model={empty} pending readyResources={0} />)
  expect(screen.getByText('正在读取节点日历…')).toBeTruthy()
})

it('节点日历支持未来 60/90 天范围与节点类型筛选', () => {
  const sixty = hrNodeCalendarModel({ rows, schemaMap, today: '2026-12-24', horizonDays: 60 })
  expect(sixty.total).toBe(6)
  expect(sixty.events.map(event => event.date)).toContain('2027-02-01')
  const interviews = hrNodeCalendarModel({ rows, schemaMap, today: '2026-12-24', kinds: ['interview'] })
  expect(interviews.events.map(event => event.kind)).toEqual(['interview'])
  expect(hrNodeCalendarModel({ rows, schemaMap, today: '2026-12-24', horizonDays: 90 }).total).toBe(6)
  const onHorizonChange = vi.fn()
  const onKindChange = vi.fn()
  render(<HrNodeCalendar model={sixty} pending={false} readyResources={6} horizon={60}
    onHorizonChange={onHorizonChange} onKindChange={onKindChange} />)
  expect(screen.getByText(/未来 60 天 · 12-24 至 02-22/u)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '90 天' }))
  expect(onHorizonChange).toHaveBeenCalledWith(90)
  fireEvent.change(screen.getByRole('combobox', { name: '节点类型筛选' }), { target: { value: 'interview' } })
  expect(onKindChange).toHaveBeenCalledWith('interview')
})

const investmentSnapshot: HumanDecisionSnapshot = {
  people: { state: 'ready', data: [] },
  runs: { state: 'ready', data: [] },
  payroll: { state: 'ready', data: [] },
  projects: { state: 'ready', data: [{
    code: 'P1', name: '项目甲',
    members: { state: 'ready', data: [{ user_id: 1, user_name: '项目账号甲', status: 1, load_percent: 120 }] },
    labor: { state: 'ready', data: [{ user_id: 1, work_date: '2026-12-01', hours: 8, status: 'approved', cost_amount: '100.00' }] },
  }] },
  updated: '2026-12-25T00:00:00Z',
}

it('人员投入卡片汇总真实负荷指标、保留缺数占位并可下钻到人员视图', () => {
  const kpis = peopleInvestmentKpis(undefined)
  expect(kpis.every(kpi => kpi.value === undefined && kpi.detail.includes('来源：项目成员与工时'))).toBe(true)
  const decision = humanDecisionBoard(humanBoard(undefined), investmentSnapshot, '2026-12')
  expect(peopleInvestmentKpis(decision.peopleInvestment).map(kpi => `${kpi.label}:${kpi.value}`)).toEqual([
    '覆盖项目账号:1 个', '超配账号:1 个', '已分配未见工时:0 人', '已批准工时:8 小时', '项目人力成本:100.00 元',
  ])
  const onOpenProjects = vi.fn()
  render(<HomeMineView board={humanBoard(undefined)} decision={decision} onOpenProjects={onOpenProjects} />)
  const card = screen.getByRole('region', { name: '人员投入与负荷' })
  expect(within(card).getByText('8 小时')).toBeTruthy()
  expect(within(card).getByText('100.00 元')).toBeTruthy()
  fireEvent.click(within(card).getByRole('button', { name: '查看人员投入与负荷' }))
  expect(onOpenProjects).toHaveBeenCalled()
})

it('所选期间没有任何工时记录时提示未录入或未同步，不把全部成员标成未见工时', () => {
  const emptyHours: HumanDecisionSnapshot = {
    ...investmentSnapshot,
    projects: { state: 'ready', data: [{
      code: 'P1', name: '项目甲',
      members: { state: 'ready', data: [{ user_id: 1, user_name: '项目账号甲', status: 1, load_percent: 100 }] },
      labor: { state: 'ready', data: [] },
    }] },
  }
  const decision = humanDecisionBoard(humanBoard(undefined), emptyHours, '2026-12')
  expect(decision.peopleInvestment.recordedHours).toBe(0)
  const kpis = peopleInvestmentKpis(decision.peopleInvestment)
  expect(kpis.find(kpi => kpi.id === 'idle')).toMatchObject({
    value: undefined, detail: '本期工时尚未录入或未同步，暂不判定未见工时',
  })
  expect(kpis.find(kpi => kpi.id === 'hours')).toMatchObject({
    value: undefined, detail: '本期工时尚未录入或未同步',
  })
  render(<HomeMineView board={humanBoard(undefined)} decision={decision} />)
  expect(screen.getByText(/当前期间尚无已提交或已批准工时记录/u)).toBeTruthy()
})

it('人员投入与负荷面板展示汇总、人员负荷明细与项目投入分布', () => {
  const decision = humanDecisionBoard(humanBoard(undefined), investmentSnapshot, '2026-12')
  render(<HrPeopleInvestmentPanel board={decision} />)
  const overview = screen.getByRole('region', { name: '人员投入与负荷概览' })
  expect(overview.textContent).toContain('覆盖项目账号')
  expect(overview.textContent).toContain('超配账号')
  const people = screen.getByRole('region', { name: '人员投入与负荷明细' })
  expect(people.textContent).toContain('项目账号甲')
  expect(people.textContent).toContain('项目甲')
  expect(people.textContent).toContain('当前分配超过 100%')
  const projects = screen.getByRole('region', { name: '项目投入分布' })
  expect(projects.textContent).toContain('项目甲')
  expect(projects.textContent).toContain('100')
})
