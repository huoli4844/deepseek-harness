// @vitest-environment jsdom
/** 首页今日待办：按 HRBP 日常队列聚合待处理单据，并支持跳转对应台账。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrHomeTodos } from '../src/client/modules/human-center/HrHomeTodos.tsx'
import { hrHomeTodoGroups } from '../src/client/modules/human-center/home-todos-viewmodel.ts'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchHrRecordPage: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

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
    { id: 1, offboarding_no: 'OFF-1', status: 'PENDING', last_work_date: '2026-12-20',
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
      _reference_labels: { application_id: '吴十' } },
    { id: 32, interview_no: 'ITV-2', status: 'COMPLETED', scheduled_at: '2026-12-20T10:00:00+08:00',
      _reference_labels: { application_id: '郑十一' } },
  ],
  offers: [
    { id: 41, offer_no: 'OF-1', status: 'PENDING_APPROVAL', planned_start_date: '2027-01-05',
      _reference_labels: { candidate_id: '张三' } },
    { id: 42, offer_no: 'OF-2', status: 'APPROVED', _reference_labels: { candidate_id: '李四' } },
  ],
  'payroll-variance-tasks': [
    { id: 51, task_no: 'VT-1', title: '差异任务A', status: 'pending', deadline: '2026-12-23T18:00:00+08:00' },
    { id: 52, task_no: 'VT-2', title: '差异任务B', status: 'completed', deadline: '2026-12-23T18:00:00+08:00' },
  ],
}

afterEach(() => { cleanup(); source.fetchHrRecordPage.mockReset() })

it('按离职、合同、试用、面试、录用与工资差异生成待办分组并过滤已关闭项', () => {
  const groups = hrHomeTodoGroups({ rows, schemaMap, today: '2026-12-24' })
  expect(groups.map(group => group.id)).toEqual([
    'offboardings', 'contracts', 'probation', 'interviews', 'offers', 'payroll-variance',
  ])
  expect(groups.map(group => group.count)).toEqual([2, 3, 1, 1, 1, 1])
  const offboardings = groups[0]
  expect(offboardings?.items.map(item => item.title)).toEqual(['陈默', '林安'])
  expect(offboardings?.items[0]?.detail).toContain('最后工作日 2026-12-20（已过 4 天）')
  const contracts = groups[1]
  expect(contracts?.items.map(item => item.title)).toEqual(['李四', '张三', '王五'])
  expect(contracts?.items[0]?.detail).toContain('已过期 24 天')
  expect(contracts?.items[1]?.detail).toContain('1 天后到期')
  expect(contracts?.items[2]?.detail).toContain('未填写到期日')
  expect(groups[2]?.items[0]?.detail).toContain('已超期 6 天')
  expect(groups[3]?.items[0]?.detail).toContain('面试时间 2026-12-24 10:00')
  expect(groups[4]?.items[0]?.detail).toContain('计划到岗 2027-01-05')
  expect(groups[5]?.items[0]?.title).toBe('差异任务A')
  expect(groups[5]?.items[0]?.detail).toContain('VT-1')
  expect(hrHomeTodoGroups({ rows: {}, schemaMap, today: '2026-12-24' })).toEqual([])
})

it('今日待办面板展示分组、条目并跳转到对应单据台账', async () => {
  source.fetchHrRecordPage.mockImplementation(async (resource: string) => {
    const items = rows[resource as keyof typeof rows] ?? []
    return { items, total: items.length }
  })
  const onOpen = vi.fn()
  render(<HrHomeTodos schemaMap={schemaMap} today="2026-12-24" onOpen={onOpen} />)
  expect(await screen.findByText('共 9 项待处理')).toBeTruthy()
  expect(screen.getAllByText('离职待处理').length).toBeGreaterThan(0)
  expect(screen.getAllByText('合同签署与到期').length).toBeGreaterThan(0)
  const offboardingRow = screen.getByText('陈默').closest('tr')
  expect(offboardingRow).not.toBeNull()
  if (offboardingRow !== null) fireEvent.click(within(offboardingRow).getByRole('button'))
  await waitFor(() => { expect(onOpen).toHaveBeenCalledWith('exit', 'offboardings') })
  const offerRow = screen.getAllByText('张三').map(node => node.closest('tr')).find(row => row !== null
    && row.textContent.includes('录用单'))
  expect(offerRow).toBeTruthy()
  if (offerRow) fireEvent.click(within(offerRow).getByRole('button'))
  expect(onOpen).toHaveBeenCalledWith('recruit', 'offers')
})
