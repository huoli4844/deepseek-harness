// @vitest-environment jsdom
/** 人力只读视图：单据操作历史与员工引用对账的渲染状态。 */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrRecordHistory } from '../src/client/modules/human-center/HrRecordHistory.tsx'
import { HrReferenceAuditView } from '../src/client/modules/human-center/HrReferenceAuditView.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({
  fetchHrRecordHistory: vi.fn(),
  fetchHrReferenceAudit: vi.fn(),
}))
vi.mock('../src/client/modules/human-center/hr-audit-source.ts', () => source)

afterEach(() => {
  cleanup()
  source.fetchHrRecordHistory.mockReset()
  source.fetchHrReferenceAudit.mockReset()
})

const offboardingSchema: HrResourceSchema = {
  title: '离职单', description: '', statusField: 'status', states: ['APPROVED', 'HANDOVER'],
  statusLabels: { APPROVED: '已批准', HANDOVER: '交接中' },
  fields: [{ name: 'status', title: '状态', type: 'string', widget: 'select', enumLabels: {} }],
}

it('单据详情展示操作历史并翻译状态与动作', async () => {
  source.fetchHrRecordHistory.mockResolvedValue([{
    id: '5769', actionCode: 'UPDATE', operatedAt: '2026-12-22T18:19:04.937067+08:00',
    operatedById: '12', previousStatus: 'APPROVED', status: 'HANDOVER',
  }])
  render(<HrRecordHistory resource="offboardings" recordId={80} schema={offboardingSchema} />)
  expect(await screen.findByText('更新')).toBeTruthy()
  expect(screen.getByText('状态：已批准 → 交接中')).toBeTruthy()
  expect(screen.getByText('2026-12-22 18:19:04')).toBeTruthy()
  expect(screen.getByText('操作人 #12')).toBeTruthy()
})

it('员工引用对账展示孤儿引用与部门岗位不一致', async () => {
  source.fetchHrReferenceAudit.mockResolvedValue({
    tenantId: 3,
    orphanReferences: [{ table: 'hr_employee_lifecycle', employeeId: 38, count: 1 }],
    departmentDrifts: [{ userId: 56, memberDepartment: 0, userDepartment: 769, hasUserDrift: true, hasPositionDrift: false }],
  })
  render(<HrReferenceAuditView />)
  await waitFor(() => { expect(screen.getByText('hr_employee_lifecycle')).toBeTruthy() })
  expect(screen.getByText('#38')).toBeTruthy()
  expect(screen.getByText('#56')).toBeTruthy()
  expect(screen.getByText('是')).toBeTruthy()
  expect(screen.getByText('否')).toBeTruthy()
})

it('引用对账权限受限时显示受限提示而非空结果', async () => {
  const { BusinessReadError } = await import('../src/client/shared/business-read.ts')
  source.fetchHrReferenceAudit.mockRejectedValue(new BusinessReadError(403))
  render(<HrReferenceAuditView />)
  expect(await screen.findByText('当前账号没有读取该专题所需人力单据的权限。')).toBeTruthy()
  expect(screen.queryByText('未发现孤儿员工引用。')).toBeNull()
})
