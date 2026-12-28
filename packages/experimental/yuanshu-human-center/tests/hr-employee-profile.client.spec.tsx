// @vitest-environment jsdom
/** 员工档案 360 视图：按员工聚合多资源记录并展示分节。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrEmployeeProfileView } from '../src/client/modules/human-center/HrEmployeeProfileView.tsx'
import { HrDomainNavigationProvider } from '../src/client/modules/human-center/hr-domain-navigation.tsx'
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
  expect(model.employees).toEqual([{ key: '8', name: '张三', employeeNo: '0088', department: '质量部', position: '—',
    status: '正式在职', statusValue: 'REGULAR' }])
  expect(model.detail?.basics).toContainEqual({ label: '当前部门', value: '质量部' })
  const sectionTitles = model.detail?.sections.map(section => section.title) ?? []
  expect(sectionTitles).toEqual([
    '劳动合同', '试用评估', '任职记录', '员工变动', '入职任务', '录用记录', '入职材料核验', '录用体检', '背景调查',
    '离职记录', '离职交接', '绩效结果', '培训记录',
  ])
  expect(model.detail?.risks).toEqual([])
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
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索员工' }), { target: { value: '0088' } })
  expect(screen.getByRole('button', { name: /张三/u })).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索员工' }), { target: { value: '李四' } })
  await waitFor(() => { expect(screen.queryByRole('button', { name: /张三/u })).toBeNull() })
  expect(screen.getByText('没有匹配的员工。')).toBeTruthy()
})

it('员工列表按工号与岗位筛选，并在超过一页时提供分页', async () => {
  const pagedRows = {
    ...rows,
    members: Array.from({ length: 51 }, (_, index) => ({
      id: index + 1,
      nickname: `员工${String(index + 1).padStart(2, '0')}`,
      employee_no: `E${String(index + 1).padStart(3, '0')}`,
      department_name: '质量部',
      position_name: index === 50 ? '质量主管' : '检验员',
      lifecycle_status: 'REGULAR',
    })),
  }
  const model = hrEmployeeProfileView(pagedRows, schemaMap, undefined)
  expect(filterHrEmployees(model.employees, { keyword: 'E051', status: '', department: '' }).map(item => item.name))
    .toEqual(['员工51'])
  expect(filterHrEmployees(model.employees, { keyword: '质量主管', status: '', department: '' }).map(item => item.name))
    .toEqual(['员工51'])
  source.fetchAllHrRecords.mockImplementation(async (resource: string) =>
    pagedRows[resource as keyof typeof pagedRows] ?? [])
  render(<HrEmployeeProfileView schemaMap={schemaMap} />)
  expect(await screen.findByRole('button', { name: /员工01/u })).toBeTruthy()
  const pager = screen.getByRole('navigation', { name: '员工列表分页' })
  expect(within(pager).getByText('第 1 / 2 页')).toBeTruthy()
  expect(within(pager).getByRole('button', { name: '第 1 页' }).getAttribute('aria-current')).toBe('page')
  expect(screen.queryByRole('button', { name: /员工51/u })).toBeNull()
  fireEvent.change(within(pager).getByRole('spinbutton', { name: '跳转页码' }), { target: { value: '2' } })
  fireEvent.click(within(pager).getByRole('button', { name: '跳转' }))
  expect(await screen.findByRole('button', { name: /员工51/u })).toBeTruthy()
  expect(within(pager).getByText('第 2 / 2 页')).toBeTruthy()
  fireEvent.click(within(pager).getByRole('button', { name: '上一页' }))
  expect(await screen.findByRole('button', { name: /员工01/u })).toBeTruthy()
  fireEvent.click(within(pager).getByRole('button', { name: '第 2 页' }))
  expect(await screen.findByRole('button', { name: /员工51/u })).toBeTruthy()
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

it('员工 360 聚合录用记录、入职材料核验、录用体检与背景调查', () => {
  const complianceSchema: Readonly<Record<string, HrResourceSchema>> = {
    ...schemaMap,
    offers: schemaOf('录用单', 'status', { ONBOARDED: '已入职', ACCEPTED: '已接受' }),
    'onboarding-verifications': schemaOf('入职材料核验', 'status', { VERIFIED: '已核验' }),
    'medical-checks': schemaOf('录用体检', 'status', { REVIEWED: '已复核' }),
    'background-checks': schemaOf('背景调查', 'status', { CLEARED: '已核实' }),
  }
  const complianceRows = {
    ...rows,
    offers: [{ id: 20, employee_id: 8, offer_no: 'HOF-9', planned_start_date: '2025-12-20', status: 'ONBOARDED' }],
    'onboarding-verifications': [{ id: 21, offer_id: 20, material_type: 'ID', attachment_file_id: 31, status: 'VERIFIED',
      verification_note: '材料一致' }],
    'medical-checks': [{ id: 22, offer_id: 20, medical_provider: '体检中心', appointment_at: '2025-12-18T09:00:00+08:00',
      result_code: 'FIT', status: 'REVIEWED' }],
    'background-checks': [{ id: 23, offer_id: 20, status: 'CLEARED', consent_file_id: 32, consent_at: '2025-12-17T10:00:00+08:00',
      verification_note: '无异常' }],
  }
  const model = hrEmployeeProfileView(complianceRows, complianceSchema, '8')
  const sectionById = (id: string) => model.detail?.sections.find(section => section.id === id)
  expect(sectionById('offers')?.rows[0]?.fields).toContainEqual({ label: '录用单号', value: 'HOF-9' })
  expect(sectionById('onboarding-verifications')?.rows[0]?.fields).toContainEqual({ label: '核验说明', value: '材料一致' })
  expect(sectionById('medical-checks')?.rows[0]?.fields).toContainEqual({ label: '体检结论', value: 'FIT' })
  expect(sectionById('background-checks')?.rows[0]?.fields).toContainEqual({ label: '核实结论', value: '无异常' })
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

const riskSchemaMap: Readonly<Record<string, HrResourceSchema>> = {
  ...schemaMap,
  contracts: schemaOf('劳动合同', 'status', { SIGNED: '已签署', EXPIRED: '已过期', TERMINATED: '已终止' }),
  'probation-reviews': schemaOf('试用评估', 'status', { PENDING: '待处理', PASSED: '通过' }),
  'employee-changes': schemaOf('员工变动', 'approval_status', { PENDING: '待审批', APPROVED: '已批准' }),
  'onboarding-tasks': schemaOf('入职任务', 'status', { OPEN: '待处理', COMPLETED: '已完成' }),
  offboardings: schemaOf('离职单', 'status', { PENDING: '待审批', CLOSED: '已关闭' }),
  'offboarding-tasks': schemaOf('离职交接', 'status', { OPEN: '待处理', COMPLETED: '已完成' }),
  'performance-results': schemaOf('绩效结果', 'status', { PUBLISHED: '已发布' }),
  'training-records': schemaOf('培训记录', 'status', { COMPLETED: '已完成' }),
}

const riskRows = {
  members: [
    { id: 8, nickname: '张三', department_name: '质量部', lifecycle_status: 'REGULAR', employee_no: '0088',
      service_years: 2, employment_type: 'FULL_TIME', supervisor_employee_no: '0001' },
    { id: 9, nickname: '李四', department_name: '研发部', lifecycle_status: 'PROBATION', employee_no: '0089' },
  ],
  lifecycle: [],
  contracts: [{
    id: 2, employee_id: 8, contract_no: 'HT-1', contract_type: 'FIXED_TERM', status: 'SIGNED',
    start_date: '2023-01-02', end_date: '2025-01-01',
  }],
  'probation-reviews': [{ id: 3, employee_id: 8, review_no: 'SY-1', status: 'PENDING', due_date: '2026-12-20' }],
  assignments: [],
  'employee-changes': [{ id: 5, employee_id: 8, change_no: 'BD-1', approval_status: 'PENDING', effective_date: '2026-12-30' }],
  'onboarding-tasks': [{ id: 6, employee_id: 8, task_no: 'RW-1', task_title: '办理入职', status: 'OPEN' }],
  offboardings: [{ id: 7, employee_id: 8, offboarding_no: 'LZ-1', status: 'PENDING', last_work_date: '2026-12-31' }],
  'offboarding-tasks': [{ id: 70, offboarding_id: 7, task_no: 'JJ-1', task_type: '权限回收', status: 'OPEN', due_date: '2026-12-31' }],
  'performance-results': [{ id: 80, employee_id: 8, cycle_id: 3, calibration_score: 'A', coefficient: '1.2', status: 'PUBLISHED' }],
  'training-records': [{ id: 90, employee_id: 8, assignment_id: 12, score: '95', status: 'COMPLETED' }],
}

it('员工 360 汇总风险提示与离职、交接、绩效、培训分节', () => {
  const model = hrEmployeeProfileView(riskRows, riskSchemaMap, '8', '2026-12-26')
  expect(model.detail?.basics).toContainEqual({ label: '司龄', value: '2 年' })
  expect(model.detail?.basics).toContainEqual({ label: '直属上级工号', value: '0001' })
  expect(model.detail?.risks.map(risk => `${risk.label}:${risk.tone}:${risk.detail}`)).toEqual([
    '合同:danger:劳动合同已过期 724 天（到期日 2025-01-01）',
    '试用:warn:试用评估已超期 6 天（截止 2026-12-20）',
    '离职:warn:离职办理中：待审批，最后工作日 2026-12-31',
    '入职:warn:有 1 项入职任务未完成',
    '变动:warn:有 1 项员工变动待跟进',
  ])
  const handover = model.detail?.sections.find(section => section.id === 'handover')?.rows[0]
  expect(handover?.fields).toContainEqual({ label: '任务编号', value: 'JJ-1' })
  const performance = model.detail?.sections.find(section => section.id === 'performance')?.rows[0]
  expect(performance?.fields).toContainEqual({ label: '校准分', value: 'A' })
  const training = model.detail?.sections.find(section => section.id === 'training')?.rows[0]
  expect(training?.fields).toContainEqual({ label: '成绩', value: '95' })
})

it('员工 360 渲染风险卡片并支持从首页直达指定员工', async () => {
  source.fetchAllHrRecords.mockImplementation(async (resource: string) =>
    riskRows[resource as keyof typeof riskRows] ?? [])
  render(<HrEmployeeProfileView schemaMap={riskSchemaMap} initialSelectedKey="9" />)
  expect(await screen.findByRole('button', { name: /李四/u })).toBeTruthy()
  expect(screen.getByRole('region', { name: '员工基本信息' }).textContent).toContain('李四')
  cleanup()
  render(<HrEmployeeProfileView schemaMap={riskSchemaMap} initialSelectedKey="8" />)
  expect(await screen.findByRole('button', { name: /张三/u })).toBeTruthy()
  const risks = screen.getByRole('region', { name: '员工风险提示' })
  expect(risks.textContent).toContain('5 项需跟进')
  expect(risks.textContent).toContain('劳动合同已过期')
  await waitFor(() => {
    expect(screen.getByRole('region', { name: '员工离职交接' }).textContent).toContain('JJ-1')
  })
  expect(screen.getByRole('region', { name: '员工绩效结果' }).textContent).toContain('A')
})

it('员工 360 风险项可点击打开对应单据或台账', async () => {
  source.fetchAllHrRecords.mockImplementation(async (resource: string) =>
    riskRows[resource as keyof typeof riskRows] ?? [])
  const openRecord = vi.fn()
  render(<HrDomainNavigationProvider value={openRecord}>
    <HrEmployeeProfileView schemaMap={riskSchemaMap} initialSelectedKey="8" />
  </HrDomainNavigationProvider>)
  const risks = await screen.findByRole('region', { name: '员工风险提示' })
  await waitFor(() => { expect(within(risks).getByRole('button', { name: '查看合同' })).toBeTruthy() })
  fireEvent.click(within(risks).getByRole('button', { name: '查看合同' }))
  expect(openRecord).toHaveBeenCalledWith('contracts', 'HT-1', '2')
  fireEvent.click(within(risks).getByRole('button', { name: '查看试用评估' }))
  expect(openRecord).toHaveBeenCalledWith('probation-reviews', 'SY-1', '3')
  fireEvent.click(within(risks).getByRole('button', { name: '查看离职单' }))
  expect(openRecord).toHaveBeenCalledWith('offboardings', 'LZ-1', '7')
  fireEvent.click(within(risks).getByRole('button', { name: '查看入职任务' }))
  expect(openRecord).toHaveBeenCalledWith('onboarding-tasks', undefined, undefined)
  fireEvent.click(within(risks).getByRole('button', { name: '查看员工变动' }))
  expect(openRecord).toHaveBeenCalledWith('employee-changes', undefined, undefined)
})
