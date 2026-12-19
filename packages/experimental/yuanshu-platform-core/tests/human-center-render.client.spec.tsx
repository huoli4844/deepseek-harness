// @vitest-environment jsdom
/** 人力中心统计图渲染：缺少概览时保留明确空态，有数据时展示柱状图与曲线图。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HumanScreen } from '../src/client/modules/human-center/HumanScreen.tsx'
import { HomeMineView } from '../src/client/modules/human-center/HomeMineView.tsx'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'

vi.mock('../src/client/charts/ChartView.tsx', () => ({ ChartView: ({ spec }: {
  readonly spec: { readonly title: string; readonly kind: string }
}) => <div role="img" aria-label={spec.title} data-kind={spec.kind} /> }))

afterEach(cleanup)

it('没有数据时显示指标占位卡和明确的图表空态', () => {
  render(<HumanScreen board={humanBoard(undefined)} records={[]} loading={false}
    recordsLoading={false} error={false} />)
  expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(12)
  expect(screen.getByText('暂无可展示的员工状态数据')).toBeTruthy()
  expect(screen.getByText('暂无可展示的人员变更趋势')).toBeTruthy()
  expect(screen.getByText('暂无可展示的单据统计')).toBeTruthy()
})

it('有数据时只展示在职人员结构柱状图和近期人员变更趋势曲线图', () => {
  const board = humanBoard({
    stages: [{ status: 'PROBATION', count: 7 }, { status: 'REGULAR', count: 39 }],
    lifecycle: {
      tenure: [{ status: 'under-1', count: 46 }],
      events: [
        { id: 1, employee_id: 1, status: 'REGULAR', event_date: '2026-12-02 10:00' },
        { id: 2, employee_id: 2, status: 'REGULAR', event_date: '2026-12-02 10:00' },
        { id: 3, employee_id: 3, status: 'REGULAR', event_date: '2026-12-15 10:00' },
      ],
    },
  })
  render(<HumanScreen board={board} records={[]} loading={false} recordsLoading={false} error={false}
    showMetrics={false} section="people" />)
  expect(screen.getByRole('img', { name: '在职人员结构' }).getAttribute('data-kind')).toBe('bar')
  expect(screen.getByRole('img', { name: '近期人员变更趋势' }).getAttribute('data-kind')).toBe('line')
  expect(screen.queryByText('司龄结构')).toBeNull()
  expect(screen.queryByText('最近人员变更')).toBeNull()
})

it('运营总览展示 KPI、四张图表、岗位公共关注与资源入口', () => {
  const board = humanBoard({
    stages: [{ status: 'PROBATION', count: 7 }, { status: 'REGULAR', count: 39 }],
    metrics: { 'departures-month': 2, 'contract-due-60': 1, 'probation-overdue': 3, 'probation-due-month': 1 },
    lifecycle: {
      recent_hires: 10,
      probation_losses: 1,
      tenure: [{ status: 'under-1', count: 10 }],
      events: [{ id: 1, employee_id: 1, status: 'PROBATION', event_date: '2026-12-02 10:00' }],
    },
  })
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
  render(<HomeMineView board={board} records={records} />)
  expect(screen.getByRole('region', { name: '人力关键指标' })).toBeTruthy()
  expect(screen.getByText('全部在职')).toBeTruthy()
  expect(screen.getByText('46')).toBeTruthy()
  expect(screen.getByRole('img', { name: '在职人员结构' }).getAttribute('data-kind')).toBe('donut')
  expect(screen.getByRole('img', { name: '司龄分布' }).getAttribute('data-kind')).toBe('bar')
  expect(screen.getByRole('img', { name: '近期人员变更趋势' }).getAttribute('data-kind')).toBe('line')
  expect(screen.getByRole('img', { name: '人力业务单据分布' }).getAttribute('data-kind')).toBe('bar')
  expect(screen.getByRole('region', { name: '岗位公共关注' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '资源入口' })).toBeTruthy()
  expect(screen.getByText('B · 字段待确认')).toBeTruthy()
  expect(screen.getByText('4 条')).toBeTruthy()
})

it('运营总览缺数时显示占位与空态说明，不填入演示数字', () => {
  render(<HomeMineView board={humanBoard(undefined)} records={[]} />)
  expect(screen.getAllByText('— — —').length).toBeGreaterThanOrEqual(12)
  expect(screen.getByText('暂无可展示的员工状态数据')).toBeTruthy()
  expect(screen.getByText('暂无可展示的司龄分布')).toBeTruthy()
  expect(screen.getByText('暂无可展示的人员变更趋势')).toBeTruthy()
  expect(screen.getByText('人力资源单据暂未全部就绪，暂不绘图')).toBeTruthy()
  expect(screen.queryByRole('img')).toBeNull()
})
