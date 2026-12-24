// @vitest-environment jsdom
/** 员工档案 360 视图：按员工聚合多资源记录并展示分节。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrEmployeeProfileView } from '../src/client/modules/human-center/HrEmployeeProfileView.tsx'
import {
  filterHrEmployees, hrEmployeeDepartmentOptions, hrEmployeeProfileView, hrEmployeeStatusOptions,
} from '../src/client/modules/human-center/hr-employee-profile-viewmodel.ts'
import type { HrRecordRow, HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchAllHrRecords: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-derived-source.ts', () => source)

afterEach(() => {
  cleanup()
  source.fetchAllHrRecords.mockReset()
})

function schemaOf(title: string, statusField: string, labels: Readonly<Record<string, string>>): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(labels), statusLabels: labels,
    fields: statusField === '' ? [] : [{ name: statusField, title: '状态', type: 'string', widget: 'select', enumLabels: labels }],
  }
}

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  members: schemaOf('员工主档', '', {}),
  lifecycle: schemaOf('员工生命周期', 'status', { PROBATION: '试用期', REGULAR: '正式在职', RESIGNING: '离职办理中', TERMINATED: '已离职' }),
  contracts: schemaOf('劳动合同', 'status', { SIGNED: '已签署' }),
  'probation-reviews': schemaOf('试用评估', 'status', { PASSED: '通过' }),
  assignments: schemaOf('任职记录', 'status', { ACTIVE: '有效' }),
  'employee-changes': schemaOf('员工变动', 'approval_status', { APPROVED: '已批准' }),
  'onboarding-tasks': schemaOf('入职任务', 'status', { COMPLETED: '已完成' }),
}

const rows = {
  members: [{ id: 8, nickname: '张三', department_name: '质量部', lifecycle_status: 'REGULAR', employee_no: '0088' }],
  lifecycle: [{ id: 1, employee_id: 8, status: 'REGULAR', onboard_date: '2026-01-02T00:00:00Z' }],
  contracts: [{
    id: 2, employee_id: 8, contract_no: 'HT-1', contract_type: 'FIXED_TERM', status: 'SIGNED',
    start_date: '2026-01-02', end_date: '2029-01-01',
  }],
  'probation-reviews': [{ id: 3, employee_id: 8, review_no: 'SY-1', status: 'PASSED', due_date: '2026-04-01' }],
  assignments: [{ id: 4, employee_id: 8, assignment_code: 'RZ-1', status: 'ACTIVE', effective_from: '2026-01-02' }],
  'employee-changes': [{ id: 5, employee_id: 8, change_no: 'BD-1', approval_status: 'APPROVED', effective_date: '2026-06-01' }],
  'onboarding-tasks': [{ id: 6, employee_id: 8, task_no: 'RW-1', task_title: '办理入职', status: 'COMPLETED' }],
}

it('按员工聚合生命周期、合同、试用、任职、变动与入职任务', () => {
  const model = hrEmployeeProfileView(rows, schemaMap, undefined)
  expect(model.employees).toEqual([{ key: '8', name: '张三', department: '质量部', status: '正式在职', statusValue: 'REGULAR' }])
  expect(model.detail?.basics).toContainEqual({ label: '当前部门', value: '质量部' })
  const sectionTitles = model.detail?.sections.map(section => section.title) ?? []
  expect(sectionTitles).toEqual(['劳动合同', '试用评估', '任职记录', '员工变动', '入职任务'])
  const contract = model.detail?.sections.find(section => section.id === 'contracts')?.rows[0]
  expect(contract?.fields).toContainEqual({ label: '合同编号', value: 'HT-1' })
  expect(contract?.fields).toContainEqual({ label: '状态', value: '已签署' })
})

it('渲染员工列表、详情分节并支持姓名搜索', async () => {
  source.fetchAllHrRecords.mockImplementation(async (resource: string) => rows[resource as keyof typeof rows] ?? [])
  render(<HrEmployeeProfileView schemaMap={schemaMap} />)
  expect(await screen.findByRole('button', { name: /张三/u })).toBeTruthy()
  expect(screen.getByRole('region', { name: '员工基本信息' }).textContent).toContain('质量部')
  await waitFor(() => {
    expect(screen.getByRole('region', { name: '员工劳动合同' }).textContent).toContain('HT-1')
  })
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索员工' }), { target: { value: '李四' } })
  await waitFor(() => { expect(screen.queryByRole('button', { name: /张三/u })).toBeNull() })
  expect(screen.getByText('没有匹配的员工。')).toBeTruthy()
})

it('员工档案支持按状态与部门筛选，并生成对应下拉项', async () => {
  const filteredRows = {
    ...rows,
    members: [
      ...rows.members,
      { id: 9, nickname: '李四', department_name: '研发部', lifecycle_status: 'TERMINATED', employee_no: '0089' },
      { id: 10, nickname: '王五', lifecycle_status: 'REGULAR', employee_no: '0090' },
      { id: 11, nickname: '赵六', department_name: '质量部', lifecycle_status: 'PROBATION', employee_no: '0091' },
    ],
  }
  const model = hrEmployeeProfileView(filteredRows, schemaMap, undefined)
  expect(hrEmployeeStatusOptions(model.employees)).toEqual([
    { value: '__active__', label: '全部在职' },
    { value: 'PROBATION', label: '试用期' },
    { value: 'REGULAR', label: '正式在职' },
    { value: 'TERMINATED', label: '已离职' },
  ])
  expect(hrEmployeeDepartmentOptions(model.employees)).toEqual([
    { value: '研发部', label: '研发部' },
    { value: '质量部', label: '质量部' },
    { value: '—', label: '未填写部门' },
  ])
  expect(filterHrEmployees(model.employees, { keyword: '', status: 'TERMINATED', department: '' }).map(e => e.name))
    .toEqual(['李四'])
  expect(filterHrEmployees(model.employees, { keyword: '', status: '', department: '质量部' })
    .map(e => e.name).sort()).toEqual(['张三', '赵六'].sort())
  source.fetchAllHrRecords.mockImplementation(async (resource: string) =>
    filteredRows[resource as keyof typeof filteredRows] ?? [])
  render(<HrEmployeeProfileView schemaMap={schemaMap} />)
  expect(await screen.findByRole('button', { name: /张三/u })).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: '员工状态筛选' }), { target: { value: 'TERMINATED' } })
  await waitFor(() => { expect(screen.queryByRole('button', { name: /张三/u })).toBeNull() })
  expect(screen.getByRole('button', { name: /李四/u })).toBeTruthy()
  expect(screen.getByText('共 4 人 · 当前 1 人')).toBeTruthy()
  expect(screen.getByRole('region', { name: '员工基本信息' }).textContent).toContain('李四')
  fireEvent.change(screen.getByRole('combobox', { name: '员工状态筛选' }), { target: { value: '' } })
  fireEvent.change(screen.getByRole('combobox', { name: '员工部门筛选' }), { target: { value: '质量部' } })
  await waitFor(() => { expect(screen.queryByRole('button', { name: /李四/u })).toBeNull() })
  expect(screen.getByRole('button', { name: /张三/u })).toBeTruthy()
  expect(screen.getByRole('button', { name: /赵六/u })).toBeTruthy()
})

it('员工主档未返回时显示整页骨架，其他资源加载中或失败时对应分节显示骨架或隐藏', async () => {
  let releaseMembers: (value: readonly HrRecordRow[]) => void = () => {}
  let releaseContracts: (value: readonly HrRecordRow[]) => void = () => {}
  source.fetchAllHrRecords.mockImplementation((resource: string) => {
    if (resource === 'members') return new Promise((resolve) => { releaseMembers = resolve })
    if (resource === 'contracts') return new Promise((resolve) => { releaseContracts = resolve })
    if (resource === 'probation-reviews') return Promise.reject(new Error('boom'))
    return Promise.resolve(rows[resource as keyof typeof rows] ?? [])
  })
  render(<HrEmployeeProfileView schemaMap={schemaMap} />)
  expect(screen.getByRole('status', { name: '正在读取员工档案' })).toBeTruthy()
  releaseMembers(rows.members)
  expect(await screen.findByRole('button', { name: /张三/u })).toBeTruthy()
  expect(screen.getByRole('status', { name: '正在读取劳动合同' })).toBeTruthy()
  await waitFor(() => { expect(screen.queryByRole('region', { name: '员工试用评估' })).toBeNull() })
  releaseContracts(rows.contracts)
  await waitFor(() => {
    expect(screen.getByRole('region', { name: '员工劳动合同' }).textContent).toContain('HT-1')
  })
})
