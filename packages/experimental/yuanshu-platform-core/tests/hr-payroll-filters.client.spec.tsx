// @vitest-environment jsdom
/** 薪酬办理视图筛选回归：风险下钻标签、批次周期范围、关键字、状态与只看异常。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrPayrollBlockers } from '../src/client/modules/human-center/HrPayrollBlockers.tsx'
import { HrPayrollComponents } from '../src/client/modules/human-center/HrPayrollComponents.tsx'
import { HrPayrollSheet } from '../src/client/modules/human-center/HrPayrollSheet.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchHrRecordPage: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>,
  fields: readonly { name: string; title: string; enumLabels?: Readonly<Record<string, string>> }[] = []): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: fields.map(field => ({ ...field, type: 'string', widget: 'input', enumLabels: field.enumLabels ?? {} })),
  }
}

function mockRows(rows: Readonly<Record<string, readonly Record<string, unknown>[]>>): void {
  source.fetchHrRecordPage.mockImplementation(async (resource: string) => {
    const items = rows[resource] ?? []
    return { items, total: items.length }
  })
}

afterEach(() => { cleanup(); source.fetchHrRecordPage.mockReset() })

it('发薪前校验按风险筛选阻断项与差异任务，并显示风险标签', async () => {
  mockRows({
    'payroll-runs': [{ id: 1, period: '2026-12', run_no: 'PAY-1', status: 'PENDING_CONFIRM' }],
    'payroll-items': [
      { id: 11, run_id: 1, employee_id: 8, coefficient: null, gross_cents: 100000, status: 'DRAFT',
        _reference_labels: { employee_id: '张三' } },
      { id: 12, run_id: 1, employee_id: 9, coefficient: 1.2, gross_cents: null, variance_cents: 500,
        status: 'DRAFT', _reference_labels: { employee_id: '李四' } },
    ],
    'payroll-variance-tasks': [
      { id: 3, payroll_item_id: 12, title: '核对差额', owner_user_id: 2, deadline: '2026-12-25T10:00:00Z',
        status: 'pending', _reference_labels: { owner_user_id: '王主管' } },
      { id: 4, payroll_item_id: 11, title: '核对系数', owner_user_id: 2, deadline: '2026-12-26T10:00:00Z',
        status: 'pending', _reference_labels: { owner_user_id: '王主管' } },
    ],
  })
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { PENDING_CONFIRM: '待确认' }),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-variance-tasks': schemaOf('工资差异处理', 'status', { pending: '待处理' }, [
      { name: 'title', title: '任务标题' },
    ]),
  }
  const onFilterChange = vi.fn()
  const view = render(<HrPayrollBlockers schemaMap={schemaMap}
    filter={{ keyword: '', status: '', onlyAbnormal: false, issue: 'coefficient' }}
    onFilterChange={onFilterChange} />)
  expect(await screen.findByRole('search', { name: '发薪前校验筛选' })).toBeTruthy()
  const blockers = screen.getByRole('region', { name: '发薪前阻断项' })
  expect(within(blockers).getByText('张三')).toBeTruthy()
  expect(within(blockers).queryByText('李四')).toBeNull()
  const tasks = screen.getByRole('region', { name: '工资差异处理任务' })
  expect(within(tasks).getByText('核对系数')).toBeTruthy()
  expect(within(tasks).queryByText('核对差额')).toBeNull()
  expect(screen.getByText('风险：缺绩效系数')).toBeTruthy()
  expect(screen.getByText('阻断 1 条 · 待处理任务 1 条')).toBeTruthy()
  view.rerender(<HrPayrollBlockers schemaMap={schemaMap}
    filter={{ keyword: '', status: '', onlyAbnormal: false, issue: 'tasks' }}
    onFilterChange={onFilterChange} />)
  await waitFor(() => { expect(screen.getByText('风险：待处理差异任务')).toBeTruthy() })
  expect(screen.getByText('当前筛选条件下没有阻断项。')).toBeTruthy()
  const nextTasks = screen.getByRole('region', { name: '工资差异处理任务' })
  expect(within(nextTasks).getByText('核对差额')).toBeTruthy()
  expect(within(nextTasks).getByText('核对系数')).toBeTruthy()
  expect(screen.getByText('阻断 0 条 · 待处理任务 2 条')).toBeTruthy()
})

it('工资表明细按薪酬周期与批次范围加载，并支持关键字、状态与只看异常', async () => {
  mockRows({
    'payroll-runs': [
      { id: 1, period: '2026-12', run_no: 'PAY-1', status: 'DRAFT' },
      { id: 2, period: '2026-11', run_no: 'PAY-0', status: 'CONFIRMED' },
    ],
    'payroll-items': [
      { id: 11, run_id: 1, employee_id: 8, coefficient: null, gross_cents: 100000, variance_cents: 0, status: 'DRAFT',
        _reference_labels: { employee_id: '张三' } },
      { id: 12, run_id: 1, employee_id: 9, coefficient: 1.2, gross_cents: null, variance_cents: 500, status: 'DRAFT',
        _reference_labels: { employee_id: '李四' } },
      { id: 13, run_id: 1, employee_id: 10, coefficient: 1.0, gross_cents: 300000, variance_cents: 0, status: 'LOCKED',
        _reference_labels: { employee_id: '赵六' } },
      { id: 14, run_id: 2, employee_id: 11, coefficient: 1.0, gross_cents: 200000, variance_cents: 0, status: 'LOCKED',
        _reference_labels: { employee_id: '王五' } },
    ],
  })
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { DRAFT: '草稿', CONFIRMED: '已确认' }, [{ name: 'run_no', title: '批次编号' }]),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿', LOCKED: '已锁定' }),
  }
  const view = render(<HrPayrollSheet schemaMap={schemaMap} period="2026-12" />)
  expect(await screen.findByRole('region', { name: '工资表明细' })).toBeTruthy()
  const batchSelect = screen.getByRole('combobox', { name: '选择工资批次' })
  expect(within(batchSelect).getAllByRole('option')).toHaveLength(1)
  expect(screen.queryByText('王五')).toBeNull()
  const toolbar = screen.getByRole('search', { name: '工资表明细筛选' })
  expect(within(toolbar).getByText('筛选后 3 条 / 共 3 条')).toBeTruthy()
  fireEvent.change(within(toolbar).getByPlaceholderText('编号、姓名或标题'), { target: { value: '张三' } })
  expect(within(toolbar).getByText('筛选后 1 条 / 共 3 条')).toBeTruthy()
  expect(screen.queryByText('李四')).toBeNull()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  fireEvent.click(within(toolbar).getByRole('checkbox', { name: '只看异常' }))
  expect(within(toolbar).getByText('筛选后 2 条 / 共 3 条')).toBeTruthy()
  expect(screen.queryByText('赵六')).toBeNull()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  fireEvent.change(within(toolbar).getByRole('combobox', { name: '工资表明细筛选状态' }),
    { target: { value: 'LOCKED' } })
  expect(within(toolbar).getByText('筛选后 1 条 / 共 3 条')).toBeTruthy()
  expect(screen.getByText('赵六')).toBeTruthy()
  view.rerender(<HrPayrollSheet schemaMap={schemaMap} period="2026-11" />)
  await waitFor(() => { expect(within(toolbar).getByText('筛选后 1 条 / 共 1 条')).toBeTruthy() })
  expect(screen.getByText('王五')).toBeTruthy()
})

it('薪酬科目明细支持状态筛选、只看异常与周期范围切换', async () => {
  mockRows({
    'payroll-runs': [
      { id: 1, period: '2026-12', run_no: 'PAY-1', status: 'DRAFT' },
      { id: 2, period: '2026-11', run_no: 'PAY-0', status: 'DRAFT' },
    ],
    'payroll-items': [
      { id: 11, run_id: 1, employee_id: 8, status: 'DRAFT', _reference_labels: { employee_id: '张三' } },
      { id: 12, run_id: 2, employee_id: 9, status: 'DRAFT', _reference_labels: { employee_id: '李四' } },
    ],
    'payroll-components': [
      { id: 1, payroll_item_id: 11, component_code: 'BASE', component_name: '基本工资', amount_cents: 800000,
        source_type: 'BASE', source_ref: 'S-1', status: 'CALCULATED' },
      { id: 2, payroll_item_id: 12, component_code: 'BONUS', component_name: '奖金', amount_cents: 200000,
        status: 'VOIDED' },
      { id: 3, payroll_item_id: 99, component_code: 'ALLOW', component_name: '补贴', amount_cents: 10000,
        status: 'ACTIVE' },
    ],
  })
  const schemaMap = {
    'payroll-runs': schemaOf('工资批次', 'status', { DRAFT: '草稿' }, [{ name: 'run_no', title: '批次编号' }]),
    'payroll-items': schemaOf('员工工资明细', 'status', { DRAFT: '草稿' }),
    'payroll-components': schemaOf('工资科目', 'status', { CALCULATED: '已计算', ACTIVE: '有效', VOIDED: '已作废' }),
  }
  const view = render(<HrPayrollComponents schemaMap={schemaMap} />)
  expect(await screen.findByRole('region', { name: '工资科目明细' })).toBeTruthy()
  const toolbar = screen.getByRole('search', { name: '薪酬科目明细筛选' })
  expect(within(toolbar).getByText('筛选后 3 条 / 共 3 条')).toBeTruthy()
  fireEvent.click(within(toolbar).getByRole('checkbox', { name: '只看异常' }))
  expect(within(toolbar).getByText('筛选后 2 条 / 共 3 条')).toBeTruthy()
  expect(screen.queryByText('基本工资')).toBeNull()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  fireEvent.change(within(toolbar).getByRole('combobox', { name: '薪酬科目明细筛选状态' }),
    { target: { value: 'VOIDED' } })
  expect(within(toolbar).getByText('筛选后 1 条 / 共 3 条')).toBeTruthy()
  expect(screen.getByText('奖金')).toBeTruthy()
  view.rerender(<HrPayrollComponents schemaMap={schemaMap} period="2026-12" />)
  await waitFor(() => { expect(within(toolbar).getByText('筛选后 0 条 / 共 1 条')).toBeTruthy() })
  expect(screen.getByText('当前筛选条件下没有工资科目记录。')).toBeTruthy()
  fireEvent.click(within(toolbar).getByRole('button', { name: '重置' }))
  expect(within(toolbar).getByText('筛选后 1 条 / 共 1 条')).toBeTruthy()
  expect(screen.getByText('基本工资')).toBeTruthy()
  expect(screen.queryByText('奖金')).toBeNull()
})
