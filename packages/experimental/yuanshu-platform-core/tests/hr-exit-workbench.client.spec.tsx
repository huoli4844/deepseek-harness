// @vitest-environment jsdom
/** 离职工作台：验证离职 KPIs、未关闭离职单与未完成交接任务的时限和台账下钻。 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrDomainNavigationProvider } from '../src/client/modules/human-center/hr-domain-navigation.tsx'
import type { HrRecordRow, HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'
import type { HumanBoard } from '../src/client/modules/human-center/model.ts'

const mocks = vi.hoisted(() => ({ useHrOverviewRows: vi.fn() }))
vi.mock('../src/client/modules/human-center/useHrOverviewRows.ts', () => ({
  useHrOverviewRows: mocks.useHrOverviewRows,
  overviewPartNotice: () => undefined,
}))
vi.mock('../src/client/shared/personal-identity.ts', () => ({
  createAccessRead: () => async () => ({ state: 'ready', userId: 7, permissions: null }),
  accessAllows: () => false,
}))

import { HrExitWorkbench } from '../src/client/modules/human-center/HrExitWorkbench.tsx'
import { hrExitWorkbench } from '../src/client/modules/human-center/hr-exit-workbench-viewmodel.ts'

function schemaOf(title: string, statusField: string, labels: Readonly<Record<string, string>>,
  extraFields: readonly string[]): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(labels), statusLabels: labels,
    fields: extraFields.map(name => ({ name, title: name, type: 'string', widget: 'input', enumLabels: {} })),
  }
}

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  offboardings: schemaOf('离职单', 'status', { PENDING: '待审批', CLOSED: '已关闭' },
    ['employee_id', 'offboarding_no', 'last_work_date']),
  'offboarding-tasks': schemaOf('离职交接', 'status', { OPEN: '待处理', COMPLETED: '已完成' },
    ['task_no', 'task_type', 'offboarding_id', 'owner_user_id', 'due_date']),
  'post-employment': schemaOf('离职后跟踪', 'status', { ACTIVE: '跟踪中', EXPIRED: '已过期' },
    ['employee_id']),
}

const board: HumanBoard = {
  cards: [
    { label: '离职办理中', value: '1', source: '员工生命周期概览' },
    { label: '本月离职', value: '2', source: '员工生命周期概览' },
  ],
  workforce: undefined,
  tenure: undefined,
  events: undefined,
  eventTrend: undefined,
}

const rows: Readonly<Record<string, readonly HrRecordRow[]>> = {
  offboardings: [
    { id: 1, offboarding_no: 'OB-1', status: 'PENDING', last_work_date: '2026-12-20',
      _reference_labels: { employee_id: '陈默' } },
    { id: 2, offboarding_no: 'OB-2', status: 'PENDING', last_work_date: '2026-12-28',
      _reference_labels: { employee_id: '林安' } },
    { id: 3, offboarding_no: 'OB-3', status: 'CLOSED', last_work_date: '2026-12-01',
      _reference_labels: { employee_id: '已关闭员工' } },
  ],
  'offboarding-tasks': [
    { id: 11, task_no: 'T-1', task_type: '权限回收', offboarding_id: 1, status: 'OPEN', due_date: '2026-12-22',
      owner_user_id: 7, _reference_labels: { offboarding_id: 'OB-1', owner_user_id: 'IT 张磊' } },
    { id: 12, task_no: 'T-2', task_type: '工牌回收', offboarding_id: 1, status: 'COMPLETED', due_date: '2026-12-20' },
  ],
  'post-employment': [
    { id: 21, status: 'ACTIVE', employee_id: 1 },
    { id: 22, status: 'EXPIRED', employee_id: 2 },
  ],
}

afterEach(() => { cleanup(); mocks.useHrOverviewRows.mockReset() })

it('从离职单据派生 KPI、未关闭离职单与未完成交接任务', () => {
  const model = hrExitWorkbench({ board, rows, schemaMap, today: '2026-12-24' })
  expect(model.kpis.map(kpi => `${kpi.label}:${kpi.value}`)).toEqual([
    '离职办理中:1', '本月离职:2', '未关闭离职单:2', '待完成交接任务:1', '离职后跟踪中:1',
  ])
  expect(model.offboardings.map(item => `${item.title}:${item.timing}`)).toEqual([
    '陈默:已过 4 天', '林安:4 天后',
  ])
  expect(model.offboardings[0]?.overdue).toBe(true)
  expect(model.offboardings[1]?.overdue).toBe(false)
  expect(model.tasks.map(item => `${item.taskNo}:${item.timing}`)).toEqual(['T-1:已过 2 天'])
  expect(model.tasks[0]).toMatchObject({
    taskLabel: '权限回收', offboarding: 'OB-1', owner: 'IT 张磊', statusLabel: '待处理', overdue: true,
  })
  const mine = hrExitWorkbench({ board, rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  expect(mine.tasks[0]).toMatchObject({ ownership: 'mine', ownerField: '负责人', ownerLabel: 'IT 张磊' })
  const other = hrExitWorkbench({ board, rows, schemaMap, today: '2026-12-24', currentUserId: 8 })
  expect(other.tasks[0]?.ownership).toBe('other')
})

it('资源缺失时不编造数值与待办', () => {
  const model = hrExitWorkbench({ board: { ...board, cards: [] }, rows: {}, schemaMap, today: '2026-12-24' })
  expect(model.kpis.map(kpi => kpi.value)).toEqual([undefined, undefined, undefined, undefined, undefined])
  expect(model.offboardings).toEqual([])
  expect(model.tasks).toEqual([])
})

it('离职工作台渲染 KPI 与待办表格，并支持进入对应单据台账', async () => {
  mocks.useHrOverviewRows.mockReturnValue({
    parts: Object.fromEntries(Object.entries(rows).map(([resource, list]) => [resource, { state: 'ready', rows: list }])),
    loading: false,
    reload: vi.fn(),
  })
  const openRecord = vi.fn()
  render(<HrDomainNavigationProvider value={openRecord}>
    <HrExitWorkbench board={board} schemaMap={schemaMap} today="2026-12-24" />
  </HrDomainNavigationProvider>)
  const kpi = screen.getByRole('region', { name: '离职交接关键指标' })
  expect(kpi.textContent).toContain('未关闭离职单')
  expect(kpi.textContent).toContain('2')
  const offboardings = screen.getByRole('region', { name: '离职单待办' })
  expect(offboardings.textContent).toContain('陈默')
  expect(offboardings.textContent).toContain('已过 4 天')
  fireEvent.click(within(offboardings).getAllByRole('button', { name: '查看单据' })[0] as HTMLElement)
  expect(openRecord).toHaveBeenCalledWith('offboardings', 'OB-1')
  const tasks = screen.getByRole('region', { name: '交接任务待办' })
  expect(tasks.textContent).toContain('T-1')
  expect(tasks.textContent).toContain('IT 张磊')
  const minePanel = await screen.findByLabelText('我的交接任务')
  expect(within(minePanel).getByText('T-1')).toBeTruthy()
  fireEvent.click(within(minePanel).getByRole('button', { name: '查看单据' }))
  expect(openRecord).toHaveBeenCalledWith('offboarding-tasks', 'T-1')
  fireEvent.click(within(tasks).getByRole('tab', { name: '岗位公共交接任务 0' }))
  expect(within(screen.getByLabelText('岗位公共交接任务')).getByText('当前没有岗位公共交接任务。')).toBeTruthy()
})
