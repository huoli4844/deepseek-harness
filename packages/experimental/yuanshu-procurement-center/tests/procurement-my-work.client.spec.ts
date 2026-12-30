/** 采购待办贡献测试：仅提交当前员工的采购待办，受限时不输出伪造事项，跳转目标为采购工作台。 */
import { expect, it } from 'vitest'
import type { ProcurementDashboardData, ProcurementRecord } from '../src/client/modules/procurement-center/dashboard-model.ts'
import type { PersonalAccess } from '../src/client/shared/personal-identity.ts'
import { createProcurementMyWorkContribution } from '../src/client/modules/procurement-center/procurement-my-work.ts'
import type { ProcurementMyWorkSnapshot } from '../src/client/modules/procurement-center/procurement-my-work-source.ts'

const ready = (data: readonly ProcurementRecord[]) => ({ state: 'ready' as const, data })
const access: PersonalAccess = { state: 'ready', userId: 7, permissions: [] }
const data: ProcurementDashboardData = {
  orders: ready([
    { id: 101, code: 'PO-MINE', supplier_name: '供应商甲', buyer_user_id: 7, status: 'confirmed',
      order_date: '2026-12-01', promised_date: '2099-01-01' },
    { id: 102, code: 'PO-OTHER', supplier_name: '供应商乙', buyer_user_id: 8, status: 'confirmed',
      promised_date: '2099-01-01' },
  ]),
  requisitions: ready([
    { id: 201, code: 'PR-MINE', purpose: '办公耗材', status: 'pending', applicant_user_id: 7,
      approver_user_id: 8, required_date: '2099-01-02' },
  ]),
  suppliers: ready([
    { id: 301, name: '待准入供应商甲', code: 'SUP-1', owner_user_id: 7, admission_status: 'pending', status: 1 },
  ]),
  dictionaries: { ss_supplier_type: {}, shaoshi_admission_status: {} },
}

it('只提交当前员工的采购待办，并指向采购工作台', async () => {
  const source = createProcurementMyWorkContribution(async (): Promise<ProcurementMyWorkSnapshot> => ({ data, access }))
  expect(source.panelId).toBe('yuanshu-procurement-center')
  expect(source.openLabel).toBe('打开采购工作台')
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  const titles = result.items.map(item => item.title)
  expect(titles).toContain('PO-MINE')
  expect(titles).toContain('PR-MINE')
  expect(titles).toContain('待准入供应商甲')
  expect(titles).not.toContain('PO-OTHER')
  expect(result.summary).toContain('3 项')
})

it('员工权限受限时返回受限状态且不输出待办', async () => {
  const source = createProcurementMyWorkContribution(async (): Promise<ProcurementMyWorkSnapshot> =>
    ({ data, access: { state: 'denied' } }))
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('denied')
  expect(result.items).toEqual([])
  expect(result.deniedText).toContain('个人采购待办暂不可用')
  expect(result.summary).toBeUndefined()
})
