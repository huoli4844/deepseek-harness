// @vitest-environment jsdom
/** 人力单据表单：受保护状态流转、可写字段过滤与关联 facts 回填。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrRecordForm } from '../src/client/modules/human-center/HrRecordForm.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({
  fetchHrFieldOptions: vi.fn(),
  createHrRecord: vi.fn(),
  updateHrRecord: vi.fn(),
  uploadHrFile: vi.fn(),
}))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

afterEach(() => {
  cleanup()
  for (const fn of Object.values(source)) fn.mockReset()
})

function selectOf(element: HTMLElement): HTMLSelectElement {
  if (!(element instanceof HTMLSelectElement)) throw new Error('期望下拉框控件')
  return element
}

const offerSchema: HrResourceSchema = {
  title: '录用单', description: '录用流程', statusField: 'status', defaultStatus: 'DRAFT',
  states: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'],
  statusLabels: { DRAFT: '草稿', PENDING_APPROVAL: '待审批', APPROVED: '已批准' },
  transitions: ['DRAFT', 'DRAFT>PENDING_APPROVAL', 'PENDING_APPROVAL>APPROVED'],
  fields: [
    { name: 'candidate_id', title: '候选人', type: 'integer', widget: 'reference', enumLabels: {}, reference: 'candidates',
      referenceBackfill: ['position_id'], writable: true },
    { name: 'position_id', title: '岗位', type: 'integer', widget: 'reference', enumLabels: {}, reference: 'sys_positions',
      writable: true },
    { name: 'approval_level', title: '审批级别', type: 'string', widget: 'input', enumLabels: {}, writable: false },
    { name: 'status', title: '状态', type: 'string', widget: 'select', enumLabels: {}, writable: true,
      options: [{ value: 'DRAFT', label: '草稿' }, { value: 'PENDING_APPROVAL', label: '待审批' }, { value: 'APPROVED', label: '已批准' }] },
  ],
}

it('受保护状态只允许按 transitions 推进状态，且不展示不可写字段', async () => {
  source.updateHrRecord.mockResolvedValue({ id: 8 })
  source.fetchHrFieldOptions.mockResolvedValue([{ value: '9', label: '张三' }])
  render(<HrRecordForm resource="offers" schema={offerSchema} mode="edit"
    record={{ id: 8, candidate_id: 9, status: 'PENDING_APPROVAL', _reference_labels: { candidate_id: '张三' } }}
    onClose={() => {}} onSaved={() => {}} />)
  expect(screen.queryByText('审批级别')).toBeNull()
  await waitFor(() => { expect(screen.getByRole('combobox', { name: '候选人' })).toBeTruthy() })
  expect(selectOf(screen.getByRole('combobox', { name: '候选人' })).disabled).toBe(true)
  const status = selectOf(screen.getByRole('combobox', { name: '状态' }))
  expect([...status.options].map(option => option.value)).toEqual(['', 'PENDING_APPROVAL', 'APPROVED'])
  fireEvent.change(status, { target: { value: 'APPROVED' } })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await waitFor(() => {
    expect(source.updateHrRecord).toHaveBeenCalledWith('offers', 8, { status: 'APPROVED' }, expect.anything())
  })
})

it('存在上级字段的关联项在上级未填写时禁用，填写后带 parent 查询', async () => {
  source.fetchHrFieldOptions.mockImplementation(async (_resource: string, field: string) =>
    field === 'employee_id' ? [{ value: '9', label: '张三' }] : [{ value: '5', label: '岗位 KPI' }])
  const schema: HrResourceSchema = {
    title: '月度目标', description: '', statusField: undefined, states: [], statusLabels: {},
    fields: [
      { name: 'employee_id', title: '员工', type: 'integer', widget: 'reference', enumLabels: {}, reference: 'members', writable: true },
      { name: 'position_kpi_id', title: '岗位 KPI', type: 'integer', widget: 'reference', enumLabels: {}, reference: 'sys_position_kpis',
        referenceParent: 'employee_id', writable: true },
    ],
  }
  render(<HrRecordForm resource="performance-goals" schema={schema} mode="create" onClose={() => {}} onSaved={() => {}} />)
  expect(selectOf(screen.getByRole('combobox', { name: '岗位 KPI' })).disabled).toBe(true)
  expect(screen.getByText('请先填写员工')).toBeTruthy()
  await waitFor(() => {
    expect(selectOf(screen.getByRole('combobox', { name: '员工' })).querySelector('option[value="9"]')).toBeTruthy()
  })
  fireEvent.change(selectOf(screen.getByRole('combobox', { name: '员工' })), { target: { value: '9' } })
  await waitFor(() => {
    expect(source.fetchHrFieldOptions).toHaveBeenCalledWith('performance-goals', 'position_kpi_id', expect.anything(),
      expect.objectContaining({ parent: '9' }))
  })
})

it('关联字段支持关键字检索并按选项 facts 回填其他字段', async () => {
  source.fetchHrFieldOptions.mockResolvedValue([
    { value: '9', label: '张三', facts: { position_id: 3 } },
  ])
  source.createHrRecord.mockResolvedValue({ id: 1 })
  render(<HrRecordForm resource="offers" schema={offerSchema} mode="create" onClose={() => {}} onSaved={() => {}} />)
  await waitFor(() => {
    expect(selectOf(screen.getByRole('combobox', { name: '候选人' })).querySelector('option[value="9"]')).toBeTruthy()
  })
  fireEvent.change(selectOf(screen.getByRole('combobox', { name: '候选人' })), { target: { value: '9' } })
  await waitFor(() => {
    expect(selectOf(screen.getByRole('combobox', { name: '岗位' })).value).toBe('3')
  })
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索候选人' }), { target: { value: '张' } })
  await waitFor(() => {
    expect(source.fetchHrFieldOptions).toHaveBeenCalledWith('offers', 'candidate_id', expect.anything(),
      expect.objectContaining({ keyword: '张' }))
  })
})
