// @vitest-environment jsdom
/** 员工全生命周期待办：验证合同、试用、入职任务与员工变动的待办派发与台账下钻。 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrDomainNavigationProvider } from '../src/client/modules/human-center/hr-domain-navigation.tsx'
import type { HrRecordRow, HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const mocks = vi.hoisted(() => ({ useHrOverviewRows: vi.fn() }))
vi.mock('../src/client/modules/human-center/useHrOverviewRows.ts', () => ({
  useHrOverviewRows: mocks.useHrOverviewRows,
  overviewPartNotice: () => undefined,
}))
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({
      createAccessRead: () => async () => ({ state: 'ready', userId: 7, permissions: null }),
      accessAllows: () => false,
    }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { HrEmployeeTodoList } from '../src/client/modules/human-center/HrEmployeeTodoList.tsx'
import { hrEmployeeTodoModel } from '../src/client/modules/human-center/hr-employee-todo-viewmodel.ts'

function schemaOf(title: string, statusField: string, labels: Readonly<Record<string, string>>,
  fields: readonly string[]): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(labels), statusLabels: labels,
    fields: fields.map(name => ({ name, title: name, type: 'string', widget: 'input', enumLabels: {} })),
  }
}

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  contracts: schemaOf('劳动合同', 'status', { SIGNED: '已签署', PENDING_SIGN: '待签署', TERMINATED: '已终止' },
    ['employee_id', 'contract_no', 'end_date']),
  'probation-reviews': schemaOf('试用评估', 'status', { PENDING: '待处理', PASSED: '已通过' },
    ['employee_id', 'review_no', 'due_date']),
  'onboarding-tasks': schemaOf('入职任务', 'status', { OPEN: '待处理', COMPLETED: '已完成' },
    ['task_no', 'task_name', 'employee_id', 'due_date']),
  'employee-changes': schemaOf('员工变动', 'status', { PENDING: '待审批', SOURCE_APPROVED: '源部门已批', APPROVED: '已批准' },
    ['employee_id', 'change_no', 'change_type', 'effective_date']),
}

const rows: Readonly<Record<string, readonly HrRecordRow[]>> = {
  contracts: [
    { id: 1, employee_id: 1, contract_no: 'HT-1', status: 'SIGNED', end_date: '2026-12-25',
      _reference_labels: { employee_id: '张三' } },
    { id: 2, contract_no: 'HT-2', status: 'PENDING_SIGN', end_date: null, _reference_labels: { employee_id: '王五' } },
    { id: 3, contract_no: 'HT-3', status: 'TERMINATED', end_date: '2026-12-26', _reference_labels: { employee_id: '已终止' } },
    { id: 4, contract_no: 'HT-4', status: 'SIGNED', end_date: '2027-03-01', _reference_labels: { employee_id: '远期' } },
  ],
  'probation-reviews': [
    { id: 21, review_no: 'SY-1', status: 'PENDING', due_date: '2026-12-18', _reference_labels: { employee_id: '钱七' } },
    { id: 22, review_no: 'SY-2', status: 'PASSED', due_date: '2026-12-18', _reference_labels: { employee_id: '孙八' } },
    { id: 23, review_no: 'SY-3', status: 'PENDING', due_date: '2027-03-01', _reference_labels: { employee_id: '远期试用' } },
  ],
  'onboarding-tasks': [
    { id: 31, task_no: 'OB-1', task_name: '入职材料提交', status: 'OPEN', due_date: '2026-12-20',
      owner_user_id: 7, _reference_labels: { employee_id: '周九', owner_user_id: 'HR 李' } },
    { id: 32, task_no: 'OB-2', task_name: '已完成任务', status: 'COMPLETED', due_date: '2026-12-20' },
    { id: 33, task_no: 'OB-3', task_name: '远期任务', status: 'OPEN', due_date: '2027-01-20' },
  ],
  'employee-changes': [
    { id: 41, change_no: 'CH-1', change_type: '调岗', status: 'PENDING', effective_date: '2026-12-20',
      _reference_labels: { employee_id: '吴十' } },
    { id: 42, change_no: 'CH-2', change_type: '调薪', status: 'APPROVED', effective_date: '2026-12-20' },
    { id: 43, change_no: 'CH-3', change_type: '晋升', status: 'SOURCE_APPROVED', effective_date: '2026-12-30',
      _reference_labels: { employee_id: '郑十一' } },
  ],
}

afterEach(() => { cleanup(); mocks.useHrOverviewRows.mockReset() })

it('按合同、试用、入职任务与员工变动生成具体待办并计算时限', () => {
  const model = hrEmployeeTodoModel({ rows, schemaMap, today: '2026-12-24' })
  expect(model.todos.map(item => item.type)).toEqual([
    '合同签署与到期', '合同签署与到期', '试用评估待办', '入职任务待办', '员工变动待审批', '员工变动待审批',
  ])
  expect(model.todos.find(item => item.target === '张三')?.detail).toContain('到期日 2026-12-25（1 天后到期）')
  expect(model.todos.find(item => item.target === '王五')?.detail).toContain('未填写到期日')
  expect(model.todos.find(item => item.target === '王五')?.tone).toBe('warn')
  expect(model.todos.find(item => item.target === '钱七')?.detail).toContain('已超期 6 天')
  expect(model.todos.find(item => item.target === '周九')?.detail).toContain('入职材料提交')
  expect(model.todos.find(item => item.target === '周九')?.detail).toContain('已超期 4 天')
  expect(model.todos.find(item => item.target === '吴十')?.detail).toContain('已过 4 天')
  expect(model.todos.find(item => item.target === '郑十一')?.detail).toContain('6 天后生效')
  expect(model.todos.some(item => item.target === '已终止' || item.target === '远期')).toBe(false)
  const mine = hrEmployeeTodoModel({ rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  expect(mine.todos.find(item => item.target === '周九')).toMatchObject({
    ownership: 'mine', ownerField: '负责人', ownerLabel: 'HR 李',
  })
  expect(mine.todos.find(item => item.target === '张三')?.ownership).toBe('public')
  const other = hrEmployeeTodoModel({ rows, schemaMap, today: '2026-12-24', currentUserId: 8 })
  expect(other.todos.find(item => item.target === '周九')?.ownership).toBe('other')
})

it('资源缺失时不编造待办并给出说明', () => {
  const model = hrEmployeeTodoModel({ rows: {}, schemaMap, today: '2026-12-24' })
  expect(model.todos).toEqual([])
  expect(model.note).toContain('不可用')
})

it('员工待办清单展示具体事项并可进入对应单据台账', async () => {
  mocks.useHrOverviewRows.mockReturnValue({
    parts: Object.fromEntries(Object.entries(rows).map(([resource, list]) => [resource, { state: 'ready', rows: list }])),
    loading: false,
    reload: vi.fn(),
  })
  const openRecord = vi.fn()
  const onOpenEmployee = vi.fn()
  render(<HrDomainNavigationProvider value={openRecord}>
    <HrEmployeeTodoList schemaMap={schemaMap} today="2026-12-24" onOpenEmployee={onOpenEmployee} />
  </HrDomainNavigationProvider>)
  const list = screen.getByRole('region', { name: '员工待办清单' })
  expect(list.textContent).toContain('有效 6 项')
  const mine = await screen.findByRole('tabpanel', { name: '员工我的待办' })
  expect(within(mine).getByText('周九')).toBeTruthy()
  expect(within(mine).getByText(/负责人 HR 李/u)).toBeTruthy()
  const tabs = within(screen.getByRole('tablist', { name: '员工待办分类' }))
  expect(tabs.getByRole('tab', { name: '我的待办 1' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(tabs.getByRole('tab', { name: '岗位公共待办 5' }))
  const publicList = screen.getByRole('tabpanel', { name: '员工岗位公共待办' })
  expect(within(publicList).getByText('张三')).toBeTruthy()
  fireEvent.click(within(publicList).getByRole('button', { name: '张三' }))
  expect(onOpenEmployee).toHaveBeenCalledWith('1')
  const row = screen.getByText('张三').closest('tr')
  expect(row).not.toBeNull()
  if (row !== null) fireEvent.click(within(row).getByRole('button', { name: '查看合同' }))
  expect(openRecord).toHaveBeenCalledWith('contracts', 'HT-1')
  const changeRow = screen.getByText('郑十一').closest('tr')
  expect(changeRow).not.toBeNull()
  if (changeRow !== null) fireEvent.click(within(changeRow).getByRole('button', { name: '查看变动' }))
  expect(openRecord).toHaveBeenCalledWith('employee-changes', 'CH-3')
})

it('员工待办把超期超过 90 天的记录单独归入历史积压', async () => {
  const oldRows: Readonly<Record<string, readonly HrRecordRow[]>> = {
    contracts: [{ id: 51, contract_no: 'OLD-HT', status: 'SIGNED', end_date: '2025-01-01',
      _reference_labels: { employee_id: '历史合同员工' } }],
    'probation-reviews': [{ id: 52, review_no: 'OLD-SY', status: 'PENDING', due_date: '2025-02-01',
      _reference_labels: { employee_id: '历史试用员工' } }],
    'onboarding-tasks': [{ id: 53, task_no: 'OLD-OB', task_name: '补交材料', status: 'OPEN', due_date: '2025-03-01',
      _reference_labels: { employee_id: '历史入职员工' } }],
    'employee-changes': [{ id: 54, change_no: 'OLD-CH', change_type: '调岗', status: 'PENDING',
      effective_date: '2025-04-01', _reference_labels: { employee_id: '历史变动员工' } }],
  }
  const model = hrEmployeeTodoModel({ rows: oldRows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  expect(model.todos.every(item => item.stale)).toBe(true)
  expect(model.todos).toHaveLength(4)
  mocks.useHrOverviewRows.mockReturnValue({
    parts: Object.fromEntries(Object.entries(oldRows).map(([resource, list]) => [resource, { state: 'ready', rows: list }])),
    loading: false,
    reload: vi.fn(),
  })
  render(<HrEmployeeTodoList schemaMap={schemaMap} today="2026-12-24" />)
  const list = screen.getByRole('region', { name: '员工待办清单' })
  expect(list.textContent).toContain('有效 0 项')
  expect(list.textContent).toContain('历史积压 4 项')
  const tabs = within(screen.getByRole('tablist', { name: '员工待办分类' }))
  expect(tabs.getByRole('tab', { name: '历史积压 4' }).getAttribute('aria-selected')).toBe('true')
  const history = screen.getByRole('tabpanel', { name: '员工历史积压' })
  expect(within(history).getByText('历史合同员工')).toBeTruthy()
  expect(within(history).getByText(/超期超过 90 天的历史积压/u)).toBeTruthy()
})
