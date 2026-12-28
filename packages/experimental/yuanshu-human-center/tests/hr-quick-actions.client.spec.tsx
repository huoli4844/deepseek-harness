// @vitest-environment jsdom
/** HRBP 快捷办理：校验按动作打开预填上下文的单据表单，并保存到对应资源。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrQuickActions } from '../src/client/modules/human-center/HrQuickActions.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({
  fetchHrRecordPage: vi.fn(),
  fetchHrFieldOptions: vi.fn(),
  createHrRecord: vi.fn(),
  updateHrRecord: vi.fn(),
  deleteHrRecord: vi.fn(),
  uploadHrFile: vi.fn(),
}))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

afterEach(() => {
  cleanup()
  for (const fn of Object.values(source)) fn.mockReset()
})

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  'employee-changes': {
    title: '员工变动', description: '调岗或部门调整', statusField: 'approval_status',
    states: ['PENDING'], statusLabels: { PENDING: '待审批' },
    fields: [
      { name: 'employee_id', title: '员工', type: 'integer', widget: 'reference', reference: 'members', enumLabels: {}, required: true },
      { name: 'change_no', title: '变动编号', type: 'string', widget: 'input', enumLabels: {}, required: true },
      { name: 'change_type', title: '变动类型', type: 'string', widget: 'select', enumLabels: { TRANSFER: '调岗' } },
      { name: 'effective_date', title: '生效日期', type: 'string', widget: 'date', enumLabels: {}, required: true },
      { name: 'target_department_id', title: '调入部门', type: 'integer', widget: 'reference', reference: 'departments', enumLabels: {} },
    ],
  },
}

it('按快捷动作预填员工与默认字段并提交到对应单据资源', async () => {
  source.fetchHrFieldOptions.mockResolvedValue([])
  source.createHrRecord.mockResolvedValue({ id: 99 })
  const onSaved = vi.fn()
  render(<HrQuickActions title="快捷办理" schemaMap={schemaMap} onSaved={onSaved} actions={[
    { id: 'transfer', label: '转岗/调部门', resource: 'employee-changes',
      includeFields: ['employee_id', 'change_no', 'change_type', 'effective_date', 'target_department_id'],
      initialValues: { employee_id: '8', change_type: 'TRANSFER', effective_date: '2026-12-28' },
      initialLabels: { employee_id: '张三' } },
  ]} />)
  fireEvent.click(screen.getByRole('button', { name: '转岗/调部门' }))
  expect(screen.getByRole('heading', { name: '新增员工变动' })).toBeTruthy()
  await waitFor(() => {
    expect(screen.getByRole('textbox', { name: '员工' })).toHaveProperty('value', '8')
  })
  expect(screen.getByRole('combobox', { name: '变动类型' })).toHaveProperty('value', 'TRANSFER')
  expect(screen.getByLabelText(/生效日期/)).toHaveProperty('value', '2026-12-28')
  fireEvent.change(screen.getByRole('textbox', { name: '变动编号' }), { target: { value: 'EC-001' } })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await waitFor(() => {
    expect(source.createHrRecord).toHaveBeenCalledWith('employee-changes', expect.objectContaining({
      employee_id: 8, change_no: 'EC-001', change_type: 'TRANSFER', effective_date: '2026-12-28',
    }), expect.anything())
  })
  expect(onSaved).toHaveBeenCalledWith('employee-changes', { id: 99 })
  expect(screen.getByText(/已新增「转岗\/调部门」记录/u)).toBeTruthy()
})

it('schema 尚未加载的动作不展示快捷入口', () => {
  render(<HrQuickActions title="快捷办理" schemaMap={{}} actions={[
    { id: 'transfer', label: '转岗/调部门', resource: 'employee-changes' },
  ]} />)
  expect(screen.queryByText('快捷办理')).toBeNull()
})
