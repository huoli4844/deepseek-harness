// @vitest-environment jsdom
/** 人力中心统计图渲染：缺少概览时保留明确空态，有数据时展示柱状图与曲线图。 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HomeAnalysisView } from '../src/client/modules/human-center/HomeAnalysisView.tsx'
import { HomeMineView } from '../src/client/modules/human-center/HomeMineView.tsx'
import { humanDecisionBoard } from '../src/client/modules/human-center/decision-viewmodel.ts'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: ({ spec }: {
      readonly spec: { readonly title: string; readonly kind: string }
    }) => <div role="img" aria-label={spec.title} data-kind={spec.kind} /> }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
afterEach(cleanup)

it('工作台首页展示 KPI、异常池与合并后的快捷入口，不堆叠分析图表', () => {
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
  const decision = humanDecisionBoard(board, undefined, '2026-12')
  render(<HomeMineView board={board} records={records} decision={decision} />)
  expect(screen.getByRole('region', { name: '人力关键指标' })).toBeTruthy()
  expect(screen.getByText('全部在职')).toBeTruthy()
  expect(screen.getByText('46')).toBeTruthy()
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.queryByRole('region', { name: '在职人员结构' })).toBeNull()
  expect(screen.getByRole('region', { name: '异常池' })).toBeTruthy()
  const quickLinks = screen.getByRole('region', { name: '快捷入口' })
  expect(within(quickLinks).getByRole('button', { name: /员工 360/u })).toBeTruthy()
  expect(within(quickLinks).getByText('单据台账')).toBeTruthy()
  expect(within(quickLinks).getByText('4 条')).toBeTruthy()
  expect(screen.queryByRole('region', { name: '资源入口' })).toBeNull()
  expect(screen.getByRole('region', { name: '跨业务域关注' })).toBeTruthy()
  expect(screen.getByText('已分配人员的工时证据')).toBeTruthy()
  expect(screen.getByText('工资核算与支出预测')).toBeTruthy()
  expect(screen.getAllByText('需跟进').length).toBeGreaterThan(0)
})

it('工作台首页缺数时显示占位，不填入演示数字', () => {
  render(<HomeMineView board={humanBoard(undefined)} records={[]} />)
  expect(screen.getAllByText('— — —').length).toBeGreaterThanOrEqual(8)
  expect(screen.queryByText('暂无可展示的员工状态数据')).toBeNull()
  expect(screen.queryByRole('img')).toBeNull()
})

it('人力分析展示在职人员结构、司龄分布图表与待接入指标，不显示关键岗位人员核对', () => {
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
  render(<HomeAnalysisView board={board} loading={false}
    roleStats={undefined} roleLoading={false} roleError={false} />)
  expect(screen.getByRole('img', { name: '在职人员结构' }).getAttribute('data-kind')).toBe('donut')
  expect(screen.getByRole('img', { name: '司龄分布' }).getAttribute('data-kind')).toBe('bar')
  expect(screen.queryByRole('img', { name: '近期人员变更趋势' })).toBeNull()
  expect(screen.queryByRole('img', { name: '人力业务单据分布' })).toBeNull()
  expect(screen.queryByRole('region', { name: '关键岗位人员核对' })).toBeNull()
  expect(screen.getByRole('region', { name: '待接入分析指标' })).toBeTruthy()
})
