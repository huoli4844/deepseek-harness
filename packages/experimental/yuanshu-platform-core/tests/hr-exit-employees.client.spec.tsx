// @vitest-environment jsdom
/** 离职人员名单视图：汇总已离职与离职办理中人员、关联主档与离职单并支持筛选。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrDomainNavigationProvider } from '../src/client/modules/human-center/hr-domain-navigation.tsx'
import {
  filterHrExitEmployees, hrExitEmployeeRows, hrExitEmployeeSummary,
} from '../src/client/modules/human-center/hr-exit-employees-viewmodel.ts'
import { HrTerminatedEmployeesView } from '../src/client/modules/human-center/HrTerminatedEmployeesView.tsx'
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

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  lifecycle: schemaOf('员工生命周期', 'status', { REGULAR: '正式在职', RESIGNING: '离职办理中', TERMINATED: '已离职' }, [
    { name: 'employment_type', title: '用工类型', enumLabels: { FULL_TIME: '全日制' } },
  ]),
  members: schemaOf('员工主档', '', {}, [
    { name: 'nickname', title: '姓名' }, { name: 'employee_no', title: '工号' },
    { name: 'department_name', title: '当前部门' }, { name: 'position_name', title: '岗前岗位名称' },
  ]),
  offboardings: schemaOf('离职单', 'status', { PENDING: '待审批', APPROVED: '已批准' }),
}

const lifecycleRows = [
  { id: 1, employee_id: 8, status: 'TERMINATED', employment_type: 'FULL_TIME', onboard_date: '2024-03-01',
    terminated_date: '2026-12-15T00:00:00Z', _reference_labels: { employee_id: '张三' } },
  { id: 2, employee_id: 9, status: 'RESIGNING', onboard_date: '2025-01-10', terminated_date: null,
    _reference_labels: { employee_id: '李四' } },
  { id: 3, employee_id: 10, status: 'REGULAR', onboard_date: '2025-06-01', _reference_labels: { employee_id: '王五' } },
]
const memberRows = [
  { id: 8, nickname: '张三', employee_no: '0088', department_name: '质量部', position_name: '质量工程师' },
  { id: 9, nickname: '李四', employee_no: '0089', department_name: '研发部', position_name: '研发工程师' },
  { id: 10, nickname: '王五', employee_no: '0090', department_name: '销售部', position_name: '销售经理' },
]
const offboardingRows = [
  { id: 5, employee_id: 8, offboarding_no: 'D-OB-1', last_work_date: '2026-12-15', status: 'APPROVED' },
]

afterEach(() => { cleanup(); source.fetchHrRecordPage.mockReset() })

it('汇总离职人员并关联主档与离职单，支持关键字与状态筛选', () => {
  const rows = hrExitEmployeeRows(lifecycleRows, memberRows, offboardingRows, schemaMap)
  expect(rows.map(row => row.name)).toEqual(['张三', '李四'])
  expect(rows[0]).toMatchObject({
    employeeNo: '0088', department: '质量部', position: '质量工程师', employmentType: '全日制',
    onboardDate: '2024-03-01', terminatedDate: '2026-12-15', statusLabel: '已离职',
    offboardingNo: 'D-OB-1', offboardingStatus: '已批准', offboardingKeyword: 'D-OB-1',
  })
  expect(rows[1]).toMatchObject({ terminatedDate: '—', statusLabel: '离职办理中', offboardingNo: '—' })
  expect(hrExitEmployeeSummary(rows, '2026-12-21')).toEqual({ total: 2, terminated: 1, resigning: 1, monthly: 1 })
  expect(filterHrExitEmployees(rows, { keyword: '质量', status: 'all' }).map(row => row.name)).toEqual(['张三'])
  expect(filterHrExitEmployees(rows, { keyword: 'D-OB-1', status: 'all' }).map(row => row.name)).toEqual(['张三'])
  expect(filterHrExitEmployees(rows, { keyword: '', status: 'resigning' }).map(row => row.name)).toEqual(['李四'])
})

it('离职人员视图展示汇总、名单并支持搜索与查看离职单', async () => {
  source.fetchHrRecordPage.mockImplementation(async (resource: string) => {
    const items: Readonly<Record<string, readonly Record<string, unknown>[]>> = {
      lifecycle: lifecycleRows, members: memberRows, offboardings: offboardingRows,
    }
    return { items: items[resource] ?? [], total: (items[resource] ?? []).length }
  })
  const openRecord = vi.fn()
  render(<HrDomainNavigationProvider value={openRecord}>
    <HrTerminatedEmployeesView schemaMap={schemaMap} today="2026-12-21" />
  </HrDomainNavigationProvider>)
  expect(await screen.findByText('张三')).toBeTruthy()
  expect(screen.getByText('质量部')).toBeTruthy()
  expect(screen.getByText('D-OB-1')).toBeTruthy()
  expect(screen.getByText('共 2 人')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '查看离职单' }))
  expect(openRecord).toHaveBeenCalledWith('offboardings', 'D-OB-1')
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索离职人员' }), { target: { value: '研发' } })
  await waitFor(() => { expect(screen.queryByText('D-OB-1')).toBeNull() })
  expect(screen.getByText('李四')).toBeTruthy()
  expect(screen.getByText('共 1 人')).toBeTruthy()
})
