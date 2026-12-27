// @vitest-environment jsdom
/** 首页待办操作：历史积压批量归档与公共待办认领。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrHomeTodos } from '../src/client/modules/human-center/HrHomeTodos.tsx'
import { hrHomeTodoGroups } from '../src/client/modules/human-center/home-todos-viewmodel.ts'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: ['offboarding_no', 'employee_id', 'contract_no', 'end_date', 'review_no', 'due_date',
      'task_no', 'task_name', 'owner_user_id'].map(name => ({
      name, title: name, type: 'string', widget: 'input', enumLabels: {},
    })),
  }
}

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  offboardings: schemaOf('离职单', 'status', { PENDING: '待审批', CLOSED: '已关闭' }),
  contracts: schemaOf('劳动合同', 'status', {
    SIGNED: '已签署', PENDING_SIGN: '待签署', TERMINATED: '已终止', EXPIRED: '已过期',
  }),
  'probation-reviews': schemaOf('试用评估', 'status', { PENDING: '待处理', PASSED: '通过' }),
  'onboarding-tasks': schemaOf('入职任务', 'status', { OPEN: '待处理' }),
}

const readyStatuses = {
  offboardings: 'ready' as const, contracts: 'ready' as const, 'probation-reviews': 'ready' as const,
  'onboarding-tasks': 'ready' as const,
}

afterEach(cleanup)

it('超期超过 90 天的待办归入历史积压并支持勾选后批量归档', async () => {
  const historyRows = {
    offboardings: [
      { id: 101, offboarding_no: 'OLD-OFF', status: 'PENDING', last_work_date: '2026-06-01',
        _reference_labels: { employee_id: '历史员工甲' } },
    ],
    contracts: [
      { id: 102, contract_no: 'OLD-HT', status: 'SIGNED', end_date: '2025-01-01',
        _reference_labels: { employee_id: '历史员工乙' } },
    ],
    'probation-reviews': [
      { id: 103, review_no: 'OLD-SY', status: 'PENDING', due_date: '2025-03-01',
        _reference_labels: { employee_id: '历史员工丙' } },
    ],
  }
  const groups = hrHomeTodoGroups({ rows: historyRows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  const onBatchArchive = vi.fn(async (entries: readonly { readonly title: string }[]) =>
    ({ succeeded: entries.length, failed: [] }))
  render(<HrHomeTodos groups={groups} statuses={readyStatuses} today="2026-12-24"
    identity={{ state: 'ready', userId: 7, permissions: null }} expanded
    onToggleExpand={vi.fn()} onRetry={vi.fn()} onBatchArchive={onBatchArchive} />)
  expect(screen.getByText('有效 0 项')).toBeTruthy()
  expect(screen.getByText('历史积压 3 项')).toBeTruthy()
  const tabs = within(screen.getByRole('tablist', { name: '待处理事项分类' }))
  expect(tabs.getByRole('tab', { name: '历史积压 3' }).getAttribute('aria-selected')).toBe('true')
  const history = screen.getByRole('tabpanel', { name: '历史积压' })
  expect(within(history).getByText('历史员工丙')).toBeTruthy()
  expect(within(history).getByText('需逐条核对')).toBeTruthy()
  expect(within(history).getByRole('button', { name: '归档全部可归档（2）' })).toBeTruthy()
  fireEvent.click(within(history).getByRole('checkbox', { name: '全选可归档（2）' }))
  fireEvent.click(within(history).getByRole('button', { name: '批量归档所选（2）' }))
  expect(screen.getByRole('dialog').textContent).toContain('确认将所选 2 项历史积压单据写入归档终态')
  fireEvent.click(screen.getByRole('button', { name: '确认归档' }))
  await waitFor(() => {
    expect(onBatchArchive).toHaveBeenCalledWith([
      expect.objectContaining({ resource: 'contracts', recordId: '102', field: 'status', value: 'EXPIRED' }),
      expect.objectContaining({ resource: 'offboardings', recordId: '101', field: 'status', value: 'CLOSED' }),
    ])
  })
  expect(await screen.findByText(/已归档 2 项/u)).toBeTruthy()
})

it('我的待办为空时提示负责人字段现状与认领引导', () => {
  const rows = {
    'onboarding-tasks': [
      { id: 62, task_no: 'OB-2', task_name: '设备领取', status: 'OPEN', due_date: '2026-12-26' },
    ],
  }
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  render(<HrHomeTodos groups={groups} statuses={readyStatuses} today="2026-12-24"
    identity={{ state: 'ready', userId: 7, permissions: null }} expanded
    onToggleExpand={vi.fn()} onRetry={vi.fn()} />)
  fireEvent.click(screen.getByRole('tab', { name: '我的待办 0' }))
  const panel = screen.getByRole('tabpanel', { name: '我的待办' })
  expect(panel.textContent).toContain('当前账号未匹配到负责人字段')
  expect(panel.textContent).toContain('可在“岗位公共待办”查看并认领带归属字段的单据')
})

it('公共待办可按归属字段认领为当前员工负责', async () => {
  const claimRows = {
    'onboarding-tasks': [
      { id: 62, task_no: 'OB-2', task_name: '设备领取', status: 'OPEN', due_date: '2026-12-23' },
      { id: 63, task_no: 'OB-3', task_name: '材料提交', status: 'OPEN', due_date: '2026-12-25',
        owner_user_id: 9, _reference_labels: { owner_user_id: '他人' } },
    ],
  }
  const groups = hrHomeTodoGroups({ rows: claimRows, schemaMap, today: '2026-12-24', currentUserId: 7 })
  const onClaim = vi.fn(async () => {})
  render(<HrHomeTodos groups={groups} statuses={readyStatuses} today="2026-12-24"
    identity={{ state: 'ready', userId: 7, permissions: null }} expanded
    onToggleExpand={vi.fn()} onRetry={vi.fn()} onClaim={onClaim} />)
  const claimRow = screen.getByText('设备领取').closest('tr')
  expect(claimRow).not.toBeNull()
  if (claimRow !== null) fireEvent.click(within(claimRow).getByRole('button', { name: '认领' }))
  await waitFor(() => {
    expect(onClaim).toHaveBeenCalledWith('onboarding-tasks', '62', 'owner_user_id', 7)
  })
  expect(await screen.findByText(/已认领「设备领取」/u)).toBeTruthy()
})
