// @vitest-environment jsdom
/** 首页今日待办：按 HRBP 日常队列聚合待处理单据、标记超期，并支持跳转对应台账。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrHomeTodos } from '../src/client/modules/human-center/HrHomeTodos.tsx'
import { hrHomeTodoGroups, hrHomeTodoOwnershipGroups } from '../src/client/modules/human-center/home-todos-viewmodel.ts'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: ['offboarding_no', 'employee_id', 'contract_no', 'end_date', 'review_no', 'due_date',
      'interview_no', 'scheduled_at', 'application_id', 'offer_no', 'candidate_id', 'planned_start_date',
      'task_no', 'title', 'deadline'].map(name => ({ name, title: name, type: 'string', widget: 'input', enumLabels: {} })),
  }
}

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  offboardings: schemaOf('离职单', 'status', { PENDING: '待审批', CLOSED: '已关闭' }),
  contracts: schemaOf('劳动合同', 'status', { SIGNED: '已签署', PENDING_SIGN: '待签署', TERMINATED: '已终止' }),
  'probation-reviews': schemaOf('试用评估', 'status', { PENDING: '待处理', PASSED: '通过' }),
  interviews: schemaOf('面试安排', 'status', { SCHEDULED: '已安排', COMPLETED: '已完成' }),
  offers: schemaOf('录用单', 'status', { PENDING_APPROVAL: '待审批', APPROVED: '已批准' }),
  'payroll-variance-tasks': schemaOf('工资差异处理', 'status', { pending: '待处理', completed: '已完成' }),
}

const rows = {
  offboardings: [
    { id: 1, employee_id: 1, offboarding_no: 'OFF-1', status: 'PENDING', last_work_date: '2026-12-20',
      _reference_labels: { employee_id: '陈默' } },
    { id: 2, offboarding_no: 'OFF-2', status: 'PENDING', last_work_date: '2026-12-22',
      _reference_labels: { employee_id: '林安' } },
    { id: 3, offboarding_no: 'OFF-3', status: 'CLOSED', last_work_date: '2026-12-01',
      _reference_labels: { employee_id: '已关闭员工' } },
  ],
  contracts: [
    { id: 11, contract_no: 'HT-1', status: 'SIGNED', end_date: '2026-12-25', _reference_labels: { employee_id: '张三' } },
    { id: 12, contract_no: 'HT-2', status: 'SIGNED', end_date: '2026-11-30', _reference_labels: { employee_id: '李四' } },
    { id: 13, contract_no: 'HT-3', status: 'PENDING_SIGN', end_date: null, _reference_labels: { employee_id: '王五' } },
    { id: 14, contract_no: 'HT-4', status: 'TERMINATED', end_date: '2026-11-01', _reference_labels: { employee_id: '赵六' } },
  ],
  'probation-reviews': [
    { id: 21, review_no: 'SY-1', status: 'PENDING', due_date: '2026-12-18', _reference_labels: { employee_id: '钱七' } },
    { id: 22, review_no: 'SY-2', status: 'PASSED', due_date: '2026-12-18', _reference_labels: { employee_id: '孙八' } },
    { id: 23, review_no: 'SY-3', status: 'PENDING', due_date: '2027-03-01', _reference_labels: { employee_id: '周九' } },
  ],
  interviews: [
    { id: 31, interview_no: 'ITV-1', status: 'SCHEDULED', scheduled_at: '2026-12-24T10:00:00+08:00',
      interviewer_user_id: 7, _reference_labels: { application_id: '吴十', interviewer_user_id: '孙宇' } },
    { id: 32, interview_no: 'ITV-2', status: 'COMPLETED', scheduled_at: '2026-12-20T10:00:00+08:00',
      _reference_labels: { application_id: '郑十一' } },
  ],
  offers: [
    { id: 41, offer_no: 'OF-1', status: 'PENDING_APPROVAL', planned_start_date: '2027-01-05',
      _reference_labels: { candidate_id: '张三' } },
    { id: 42, offer_no: 'OF-2', status: 'APPROVED', _reference_labels: { candidate_id: '李四' } },
  ],
  'payroll-variance-tasks': [
    { id: 51, task_no: 'VT-1', title: '差异任务A', status: 'pending', deadline: '2026-12-23T18:00:00+08:00',
      owner_user_id: 7, _reference_labels: { owner_user_id: '张磊' } },
    { id: 52, task_no: 'VT-2', title: '差异任务B', status: 'completed', deadline: '2026-12-23T18:00:00+08:00' },
  ],
}

afterEach(cleanup)

it('按后台归属字段匹配当前员工，无归属字段或无身份时保持岗位公共待办', () => {
  const mine = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  expect(mine.find(group => group.id === 'interviews')?.items[0]).toMatchObject({
    ownership: 'mine', ownerField: '面试官', ownerLabel: '孙宇',
  })
  expect(mine.find(group => group.id === 'payroll-variance')?.items[0]).toMatchObject({
    ownership: 'mine', ownerField: '负责人', ownerLabel: '张磊',
  })
  expect(mine.find(group => group.id === 'offboardings')?.items[0]).toMatchObject({
    ownership: 'public', ownerField: undefined, ownerLabel: undefined,
  })
  const other = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24', currentUserId: 8 })
  expect(other.find(group => group.id === 'interviews')?.items[0]?.ownership).toBe('other')
  const noIdentity = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24' })
  expect(noIdentity.find(group => group.id === 'interviews')?.items[0]?.ownership).toBe('public')
})

it('按归属字段把待办分组拆分为我的待办与岗位公共待办并重新计数', () => {
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  const split = hrHomeTodoOwnershipGroups(groups)
  expect(split.mine.map(group => `${group.id}:${group.count}`)).toEqual(['interviews:1', 'payroll-variance:1'])
  expect(split.public.map(group => `${group.id}:${group.count}`)).toEqual([
    'offboardings:2', 'contracts:3', 'probation:1', 'offers:1',
  ])
  expect(split.mine.reduce((sum, group) => sum + group.overdueCount, 0)).toBe(1)
})

it('入职任务与离职交接任务按 owner_user_id 匹配个人归属', () => {
  const extraSchema = {
    ...schemaMap,
    'onboarding-tasks': schemaOf('入职任务', 'status', { OPEN: '待处理' }),
    'offboarding-tasks': schemaOf('离职交接', 'status', { OPEN: '待处理' }),
  }
  const extraRows = {
    'onboarding-tasks': [
      { id: 61, task_no: 'OB-1', task_name: '材料提交', status: 'OPEN', due_date: '2026-12-23',
        owner_user_id: 7, _reference_labels: { candidate_id: '张三', owner_user_id: 'HR 李' } },
      { id: 62, task_no: 'OB-2', task_name: '设备领取', status: 'OPEN', due_date: '2026-12-23' },
    ],
    'offboarding-tasks': [
      { id: 71, task_no: 'OT-1', task_type: '权限回收', status: 'OPEN', due_date: '2026-12-22',
        owner_user_id: 8, _reference_labels: { employee_id: '陈默', owner_user_id: 'IT 张磊' } },
    ],
  }
  const groups = hrHomeTodoGroups({ rows: extraRows, schemaMap: extraSchema, today: '2026-12-24', currentUserId: 7 })
  expect(groups.map(group => group.id)).toEqual(['offboarding-tasks', 'onboarding-tasks'])
  const onboarding = groups.find(group => group.id === 'onboarding-tasks')?.items ?? []
  expect(onboarding).toHaveLength(2)
  expect(onboarding.find(item => item.title === '张三')).toMatchObject({
    ownership: 'mine', ownerField: '负责人', ownerLabel: 'HR 李',
  })
  expect(onboarding.find(item => item.title === '设备领取')).toMatchObject({ ownership: 'public', ownerLabel: undefined })
  expect(groups.find(group => group.id === 'offboarding-tasks')?.items[0]).toMatchObject({
    ownership: 'other', ownerField: '负责人', ownerLabel: 'IT 张磊',
  })
})

it('按离职、合同、试用、面试、录用与工资差异生成待办分组并过滤已关闭项', () => {
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24' })
  expect(groups.map(group => group.id)).toEqual([
    'offboardings', 'contracts', 'probation', 'interviews', 'offers', 'payroll-variance',
  ])
  expect(groups.map(group => group.count)).toEqual([2, 3, 1, 1, 1, 1])
  expect(groups.map(group => group.overdueCount)).toEqual([2, 1, 1, 0, 0, 1])
  const offboardings = groups[0]
  expect(offboardings?.items.map(item => item.title)).toEqual(['陈默', '林安'])
  expect(offboardings?.items[0]?.detail).toContain('最后工作日 2026-12-20（已过 4 天）')
  expect(offboardings?.items[0]?.overdue).toBe(true)
  const contracts = groups[1]
  expect(contracts?.items.map(item => item.title)).toEqual(['李四', '张三', '王五'])
  expect(contracts?.items[0]?.detail).toContain('已过期 24 天')
  expect(contracts?.items[1]?.detail).toContain('1 天后到期')
  expect(contracts?.items[1]?.overdue).toBe(false)
  expect(contracts?.items[2]?.detail).toContain('未填写到期日')
  expect(groups[2]?.items[0]?.detail).toContain('已超期 6 天')
  expect(groups[3]?.items[0]?.detail).toContain('面试时间 2026-12-24 10:00')
  expect(groups[3]?.items[0]?.overdue).toBe(false)
  expect(groups[4]?.items[0]?.detail).toContain('计划到岗 2027-01-05')
  expect(groups[5]?.items[0]?.title).toBe('差异任务A')
  expect(groups[5]?.items[0]?.detail).toContain('VT-1')
  expect(hrHomeTodoGroups({ rows: {}, schemaMap, today: '2026-12-24' })).toEqual([])
})

it('今日待办面板拆分我的待办与岗位公共待办，标注超期并跳转到对应单据台账', () => {
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  const statuses = {
    offboardings: 'ready' as const, contracts: 'ready' as const, 'probation-reviews': 'ready' as const,
    interviews: 'ready' as const, offers: 'ready' as const, 'payroll-variance-tasks': 'ready' as const,
  }
  const onOpen = vi.fn()
  const onToggleExpand = vi.fn()
  const baseProps = {
    groups, statuses, today: '2026-12-24',
    identity: { state: 'ready' as const, userId: 7, permissions: null },
    onRetry: vi.fn(), onOpen,
  }
  const { rerender } = render(<HrHomeTodos {...baseProps} expanded={false} onToggleExpand={onToggleExpand} />)
  expect(screen.getByText('有效 9 项')).toBeTruthy()
  expect(screen.getByText('超期 5 项')).toBeTruthy()
  const tabs = within(screen.getByRole('tablist', { name: '待处理事项分类' }))
  expect(tabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['我的待办 2', '岗位公共待办 7'])
  expect(tabs.getByRole('tab', { name: '我的待办 2' }).getAttribute('aria-selected')).toBe('true')
  const mine = screen.getByRole('tabpanel', { name: '我的待办' })
  expect(within(mine).getByText(/面试官 孙宇/u)).toBeTruthy()
  expect(within(mine).getByText(/负责人 张磊/u)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /展开全部/u })).toBeNull()
  fireEvent.click(tabs.getByRole('tab', { name: '岗位公共待办 7' }))
  expect(tabs.getByRole('tab', { name: '岗位公共待办 7' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: '展开全部 7 项' }))
  expect(onToggleExpand).toHaveBeenCalled()
  rerender(<HrHomeTodos {...baseProps} expanded onToggleExpand={onToggleExpand} />)
  const publicList = screen.getByRole('tabpanel', { name: '岗位公共待办' })
  expect(within(publicList).getAllByText('离职待处理').length).toBeGreaterThan(0)
  expect(within(publicList).getAllByText('合同签署与到期').length).toBeGreaterThan(0)
  const offboardingRow = within(publicList).getByText('陈默').closest('tr')
  expect(offboardingRow).not.toBeNull()
  if (offboardingRow !== null) {
    expect(within(offboardingRow).getByText('已超期')).toBeTruthy()
    fireEvent.click(within(offboardingRow).getByRole('button'))
  }
  expect(onOpen).toHaveBeenCalledWith('exit', 'offboardings')
  const offerRow = within(publicList).getAllByText('张三').map(node => node.closest('tr')).find(row => row !== null
    && row.textContent.includes('录用单'))
  expect(offerRow).toBeTruthy()
  if (offerRow) fireEvent.click(within(offerRow).getByRole('button'))
  expect(onOpen).toHaveBeenCalledWith('recruit', 'offers')
})

it('当前员工身份未就绪时保留岗位公共待办并给出身份提示', () => {
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24' })
  const statuses = {
    offboardings: 'ready' as const, contracts: 'ready' as const, 'probation-reviews': 'ready' as const,
    interviews: 'ready' as const, offers: 'ready' as const, 'payroll-variance-tasks': 'ready' as const,
  }
  render(<HrHomeTodos groups={groups} statuses={statuses} today="2026-12-24" identity={{ state: 'loading' }}
    expanded={false} onToggleExpand={vi.fn()} onRetry={vi.fn()} />)
  expect(within(screen.getByRole('tabpanel', { name: '岗位公共待办' })).getByText('陈默')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '我的待办 0' }))
  expect(within(screen.getByRole('tabpanel', { name: '我的待办' })).getByText('正在识别当前员工身份…')).toBeTruthy()
})

it('字段契约未就绪时先展示读取中，部分队列失败时提示并支持重试', () => {
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  const statuses = {
    offboardings: 'ready' as const, contracts: 'failure' as const, 'probation-reviews': 'ready' as const,
    interviews: 'ready' as const, offers: 'ready' as const, 'payroll-variance-tasks': 'ready' as const,
  }
  const onRetry = vi.fn()
  const { rerender } = render(<HrHomeTodos groups={groups} statuses={statuses} schemaPending
    today="2026-12-24" identity={{ state: 'ready', userId: 7, permissions: null }} expanded={false}
    onToggleExpand={vi.fn()} onRetry={onRetry} />)
  expect(screen.getByText('正在读取待处理事项…')).toBeTruthy()
  rerender(<HrHomeTodos groups={groups} statuses={statuses} today="2026-12-24"
    identity={{ state: 'ready', userId: 7, permissions: null }} expanded={false}
    onToggleExpand={vi.fn()} onRetry={onRetry} />)
  expect(screen.getByRole('alert').textContent).toContain('有 1 个待办队列读取失败')
  fireEvent.click(screen.getByRole('button', { name: '重新读取' }))
  expect(onRetry).toHaveBeenCalled()
})

it('待办按时限筛选并按紧迫程度排序，未排期归入独立分桶', () => {
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  const statuses = {
    offboardings: 'ready' as const, contracts: 'ready' as const, 'probation-reviews': 'ready' as const,
    interviews: 'ready' as const, offers: 'ready' as const, 'payroll-variance-tasks': 'ready' as const,
  }
  render(<HrHomeTodos groups={groups} statuses={statuses} today="2026-12-24"
    identity={{ state: 'ready', userId: 7, permissions: null }} expanded={false}
    onToggleExpand={vi.fn()} onRetry={vi.fn()} />)
  const panel = (() => {
    fireEvent.click(screen.getByRole('tab', { name: '岗位公共待办 7' }))
    return screen.getByRole('tabpanel', { name: '岗位公共待办' })
  })()
  const filters = within(panel).getByRole('group', { name: '待办时限筛选' })
  expect(within(filters).getByRole('button', { name: '全部 7' })).toBeTruthy()
  expect(within(filters).getByRole('button', { name: '已超期 4' })).toBeTruthy()
  fireEvent.click(within(filters).getByRole('button', { name: '未排期 1' }))
  expect(within(panel).getByText('王五')).toBeTruthy()
  expect(within(panel).queryByText('陈默')).toBeNull()
  fireEvent.click(within(filters).getByRole('button', { name: '已超期 4' }))
  expect(within(panel).getByText('陈默')).toBeTruthy()
})

it('待办行内按状态流转规则展示主操作并提交确认', async () => {
  const offboardingSchema = schemaMap.offboardings
  if (offboardingSchema === undefined) throw new Error('测试缺少离职单 schema')
  const flowSchema: HrResourceSchema = {
    ...offboardingSchema,
    transitions: ['PENDING>CLOSED'],
    fields: [...offboardingSchema.fields,
      { name: 'status', title: '状态', type: 'string', widget: 'input' as const, enumLabels: {} }],
  }
  const flowMap: Readonly<Record<string, HrResourceSchema>> = { ...schemaMap, offboardings: flowSchema }
  const groups = hrHomeTodoGroups({ rows, schemaMap: flowMap, today: '2026-12-24' })
  const statuses = {
    offboardings: 'ready' as const, contracts: 'ready' as const, 'probation-reviews': 'ready' as const,
    interviews: 'ready' as const, offers: 'ready' as const, 'payroll-variance-tasks': 'ready' as const,
  }
  const onStatusAction = vi.fn(async () => {})
  render(<HrHomeTodos groups={groups} statuses={statuses} today="2026-12-24"
    identity={{ state: 'ready', userId: 7, permissions: null }} expanded
    onToggleExpand={vi.fn()} onRetry={vi.fn()} onStatusAction={onStatusAction} />)
  const row = screen.getByText('陈默').closest('tr')
  expect(row).not.toBeNull()
  if (row !== null) fireEvent.click(within(row).getByRole('button', { name: '流转为已关闭' }))
  expect(screen.getByRole('dialog')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '确认流转' }))
  await waitFor(() => {
    expect(onStatusAction).toHaveBeenCalledWith('offboardings', '1', 'status', 'CLOSED')
  })
  expect(await screen.findByText(/已将「陈默」流转为「已关闭」/u)).toBeTruthy()
})

it('待办关联员工存在时可直接打开员工 360', () => {
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  const statuses = {
    offboardings: 'ready' as const, contracts: 'ready' as const, 'probation-reviews': 'ready' as const,
    interviews: 'ready' as const, offers: 'ready' as const, 'payroll-variance-tasks': 'ready' as const,
  }
  const onOpenEmployee = vi.fn()
  render(<HrHomeTodos groups={groups} statuses={statuses} today="2026-12-24"
    identity={{ state: 'ready', userId: 7, permissions: null }} expanded
    onToggleExpand={vi.fn()} onRetry={vi.fn()} onOpenEmployee={onOpenEmployee} />)
  fireEvent.click(screen.getByRole('tab', { name: '岗位公共待办 7' }))
  const employeeButton = screen.getAllByRole('button', { name: '陈默' })[0]
  expect(employeeButton).toBeTruthy()
  if (employeeButton !== undefined) fireEvent.click(employeeButton)
  expect(onOpenEmployee).toHaveBeenCalledWith('1')
})
