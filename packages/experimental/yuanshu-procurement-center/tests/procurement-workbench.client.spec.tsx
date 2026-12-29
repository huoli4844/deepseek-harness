// @vitest-environment jsdom
/** 采购个人工作台与写操作验证：个人归属过滤、权限提示、新建请购、交付确认二次确认与回执。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('../src/client/charts/ChartView.tsx', () => ({ ChartView: () => null }))
vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({ RoleBusinessFlow: () => null }))
import { ProcurementCenter } from '../src/client/modules/procurement-center/index.ts'
import { procurementZh } from '../src/client/modules/procurement-center/procurement-locales.ts'
import { purchaseBoardZh } from '../src/client/modules/procurement-center/dashboard-locales.ts'
import type { ProcurementDashboardData, ProcurementRecord } from '../src/client/modules/procurement-center/dashboard-model.ts'
import type { PersonalAccess } from '../src/client/shared/personal-identity.ts'
const strings: Readonly<Record<string, string>> = { ...procurementZh, ...purchaseBoardZh }
const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce<string>(
  (message, [name, value]) => message.replace(`{${name}}`, String(value)), strings[key] ?? key)
const PERMS = [
  'shaoshi.business.procurement.requisitions:create', 'shaoshi.business.procurement.requisitions:update',
  'shaoshi.business.procurement.orders:update', 'shaoshi.business.procurement.deliveries:create',
  'shaoshi.menu.suppliers:update',
]
const access: PersonalAccess = { state: 'ready', userId: 7, permissions: PERMS }
const ready = (data: readonly ProcurementRecord[]) => ({ state: 'ready' as const, data })
const orders: readonly ProcurementRecord[] = [
  { id: 101, code: 'PO-MINE', supplier_name: '供应商甲', buyer_user_id: 7, status: 'confirmed',
    order_date: '2026-12-01', promised_date: '2026-12-10', total_amount: 100, tax_amount: 13, items: [] },
  { id: 102, code: 'PO-OTHER', supplier_name: '供应商乙', buyer_user_id: 8, status: 'confirmed', promised_date: '2026-12-10' },
  { id: 103, code: 'PO-DONE', supplier_name: '供应商丙', buyer_user_id: 7, status: 'completed', promised_date: '2026-12-01' },
  { id: 105, code: 'PO-LINKED', supplier_name: '供应商丁', buyer_user_id: 8, status: 'confirmed', pr_id: 205 },
]
const data: ProcurementDashboardData = {
  orders: ready(orders), details: ready(orders), comparisons: ready([]), arrivals: ready([]),
  quotations: ready([
    { id: 401, status: 'submitted', supplier_name: '未确认字段' },
    { id: 402 },
  ]),
  requisitions: ready([
    { id: 201, code: 'PR-APPROVE', purpose: '设备备件', status: 'pending', urgency: 'high',
      approver_user_id: 7, applicant_user_id: 8, required_date: '2026-12-15' },
    { id: 202, code: 'PR-MINE', purpose: '办公耗材', status: 'draft', urgency: 'normal',
      applicant_user_id: 7, required_date: '2026-12-25' },
    { id: 203, code: 'PR-OTHER', status: 'pending', approver_user_id: 8, applicant_user_id: 8 },
    { id: 204, code: 'PR-PUBLIC', purpose: '公共待转订单', status: 'approved', applicant_user_id: 8,
      approver_user_id: 8, required_date: '2026-12-28' },
    { id: 205, code: 'PR-LINKED', purpose: '已转订单', status: 'approved', applicant_user_id: 8, approver_user_id: 8 },
  ]),
  suppliers: ready([
    { id: 301, name: '待准入供应商甲', code: 'SUP-1', owner_user_id: 7, admission_status: 'pending', status: 1 },
    { id: 302, name: '他人供应商', code: 'SUP-2', owner_user_id: 8, admission_status: 'pending', status: 1 },
  ]),
}
function dashboardSource(board: ProcurementDashboardData = data) {
  return async (_signal: AbortSignal, publish: (value: ProcurementDashboardData) => void) => { publish(board) }
}
const source = {
  ledger: async () => ({ state: 'ready' as const, data: {
    orderCount: 0, orderAmount: 0, pendingRequests: 0, receivedAmount: 0, paidAmount: 0, pendingPayment: 0, inconsistent: false } }),
  orders: async () => ({ state: 'ready' as const, data: { items: [], total: 0 } }),
}
afterEach(cleanup)

it('默认只展示当前员工的订单、请购与供应商待办，排除他人与已完结记录', async () => {
  render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()} access={async () => access} />)
  expect(await screen.findByRole('heading', { name: '我的采购待办' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /我的待办/ }).textContent).toContain('4 项')
  expect(screen.getByRole('button', { name: /^我的订单/ }).textContent).toContain('1 项')
  expect(screen.getByRole('button', { name: /^我的请购/ }).textContent).toContain('2 项')
  expect(screen.getAllByText(/PO-MINE/).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/PR-APPROVE/).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/PR-MINE/).length).toBeGreaterThan(0)
  expect(screen.getByText(/待准入供应商甲/)).toBeTruthy()
  expect(screen.queryByText(/PO-OTHER/)).toBeNull()
  expect(screen.queryByText(/PO-DONE/)).toBeNull()
  expect(screen.queryByText(/PR-OTHER/)).toBeNull()
  expect(screen.queryByText('他人供应商')).toBeNull()
  expect(screen.getAllByText(/公共队列/).length).toBeGreaterThan(0)
})

it('已批准且未转订单的请购单独列入公共队列，不占用个人待办且已关联订单的不再列入', async () => {
  render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()} access={async () => access} />)
  const publicQueue = await screen.findByRole('region', { name: '公共队列 · 已批准待转订单请购' })
  expect(within(publicQueue).getAllByText(/PR-PUBLIC/).length).toBeGreaterThan(0)
  expect(within(publicQueue).getByText('公共队列')).toBeTruthy()
  expect(screen.getByRole('button', { name: /我的待办/ }).textContent).toContain('4 项')
  expect(screen.getByRole('button', { name: /^我的请购/ }).textContent).toContain('2 项')
  expect(screen.queryByText(/PR-LINKED/)).toBeNull()
})

it('我的采购待办支持关键词搜索与按风险分组筛选', async () => {
  const rows: readonly ProcurementRecord[] = [
    { id: 501, code: 'PO-OVER', supplier_name: '供应商甲', buyer_user_id: 7, status: 'confirmed', promised_date: '2000-01-01' },
    { id: 502, code: 'PO-LATER', supplier_name: '供应商乙', buyer_user_id: 7, status: 'confirmed', promised_date: '2099-01-01' },
  ]
  const dated: ProcurementDashboardData = {
    ...data, orders: ready(rows), details: ready(rows), requisitions: ready([]), suppliers: ready([]),
    quotations: ready([]), arrivals: ready([]), comparisons: ready([]),
  }
  render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource(dated)} access={async () => access} />)
  expect(await screen.findByRole('heading', { name: '我的采购待办' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /PO-LATER/ })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('搜索我的采购待办'), { target: { value: 'PO-LATER' } })
  expect(screen.getByRole('button', { name: /PO-LATER/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /PO-OVER/ })).toBeNull()
  fireEvent.change(screen.getByLabelText('搜索我的采购待办'), { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: '已逾期 1 项' }))
  expect(screen.getByRole('button', { name: /PO-OVER/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /PO-LATER/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '已逾期 1 项' }))
  expect(screen.getByRole('button', { name: /PO-LATER/ })).toBeTruthy()
})

it('交付确认经二次确认后提交真实写接口并重新读取数据，失败时保留弹窗', async () => {
  const boardReader = vi.fn(dashboardSource())
  const write = vi.fn().mockRejectedValueOnce(new Error('交期格式无效')).mockResolvedValueOnce(undefined)
  render(<ProcurementCenter t={t} source={source} dashboardSource={boardReader} access={async () => access} write={write} />)
  fireEvent.click(await screen.findByRole('button', { name: /PO-MINE/ }))
  fireEvent.click(await screen.findByRole('button', { name: '交付确认' }))
  const dialog = within(await screen.findByRole('dialog', { name: /交付确认/ }))
  fireEvent.change(dialog.getByLabelText('确认交期'), { target: { value: '2026-12-20' } })
  fireEvent.change(dialog.getByLabelText('备注'), { target: { value: '供应商确认延期' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  expect(dialog.getByText('2026-12-20')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: '确认交付信息' }))
  expect(await dialog.findByRole('alert')).toBeTruthy()
  expect(dialog.getByRole('alert').textContent).toContain('交期格式无效')
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/purchase-orders/101/delivery', 'PUT',
    { confirmed_delivery_date: '2026-12-20', remark: '供应商确认延期' })
  fireEvent.click(dialog.getByRole('button', { name: '返回修改' }))
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认交付信息' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  await waitFor(() => { expect(boardReader.mock.calls.length).toBeGreaterThanOrEqual(2) })
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
})

it('权限不足时订单不提供写按钮，请购新建按钮禁用并给出原因', async () => {
  const denied: PersonalAccess = { state: 'ready', userId: 7, permissions: [] }
  const view = render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()} access={async () => denied} />)
  fireEvent.click(await screen.findByRole('button', { name: /PO-MINE/ }))
  expect(await screen.findByText(/当前账号未授予订单交付确认权限/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: '交付确认' })).toBeNull()
  expect(screen.queryByRole('button', { name: '新增跟进' })).toBeNull()
  view.unmount()
  render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()} access={async () => denied} />)
  fireEvent.click(await screen.findByRole('tab', { name: '请购与寻源' }))
  const create = await screen.findByRole('button', { name: '新建请购' })
  expect(create.hasAttribute('disabled')).toBe(true)
  expect(create.getAttribute('title')).toContain('请购新建操作权限')
})

it('供应商档案支持编辑并提交真实写接口，权限不足时给出原因', async () => {
  const write = vi.fn(async () => undefined)
  const view = render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()}
    access={async () => access} write={write} />)
  fireEvent.click(await screen.findByRole('tab', { name: '供应商' }))
  fireEvent.click(await screen.findByRole('button', { name: /待准入供应商甲/ }))
  fireEvent.click(await screen.findByRole('button', { name: '编辑供应商' }))
  const dialog = within(await screen.findByRole('dialog', { name: /编辑供应商/ }))
  expect(dialog.getByLabelText<HTMLInputElement>(/供应商编码/).value).toBe('SUP-1')
  expect(dialog.getByLabelText<HTMLInputElement>(/供应商名称/).value).toBe('待准入供应商甲')
  fireEvent.change(dialog.getByLabelText(/联系人/), { target: { value: '王经理' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认保存供应商' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/suppliers/301', 'PUT', expect.objectContaining({
    code: 'SUP-1', name: '待准入供应商甲', admission_status: 'pending', contact_person: '王经理',
    owner_user_id: 7, status: 1,
  }))
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  view.unmount()
  const denied: PersonalAccess = { state: 'ready', userId: 7, permissions: [] }
  render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()} access={async () => denied} />)
  fireEvent.click(await screen.findByRole('tab', { name: '供应商' }))
  fireEvent.click(await screen.findByRole('button', { name: /待准入供应商甲/ }))
  expect(await screen.findByText('当前账号未授予供应商编辑操作权限。')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '编辑供应商' })).toBeNull()
})

it('请购新建、订单跟进与供应商档案分析页签可用，只读台账不虚构写入口', async () => {
  const write = vi.fn(async () => undefined)
  render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()} access={async () => access} write={write} />)
  fireEvent.click(await screen.findByRole('tab', { name: '请购与寻源' }))
  fireEvent.click(await screen.findByRole('button', { name: '新建请购' }))
  const dialog = await screen.findByRole('dialog')
  const create = within(dialog)
  fireEvent.change(create.getByLabelText(/请购用途/), { target: { value: '新增备件请购' } })
  fireEvent.change(create.getByLabelText('紧急程度'), { target: { value: 'high' } })
  fireEvent.click(create.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(create.getByRole('button', { name: '确认创建请购' }))
  await waitFor(() => { expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/requisitions', 'POST',
    { purpose: '新增备件请购', urgency: 'high' }) })
  fireEvent.click(within(dialog).getByRole('button', { name: '完成' }))
  fireEvent.click(screen.getByRole('tab', { name: '订单与交付' }))
  fireEvent.click(await screen.findByRole('button', { name: /PO-MINE/ }))
  expect(await screen.findByRole('button', { name: '新增跟进' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '供应商' }))
  expect(await screen.findByRole('button', { name: /待准入供应商甲/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /交付确认|编辑请购/ })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '供应商分析' }))
  expect(await screen.findByRole('region', { name: '供应商分析' })).toBeTruthy()
})

it('报价单台账仅展示已确认的记录标识，交付跟进说明不虚构记录并保留订单新增跟进入口', async () => {
  render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()} access={async () => access} />)
  fireEvent.click(await screen.findByRole('tab', { name: '请购与寻源' }))
  fireEvent.click(await screen.findByRole('tab', { name: '报价单' }))
  expect(await screen.findByRole('heading', { name: '报价单' })).toBeTruthy()
  expect(screen.getAllByText(/报价单 #401/).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/报价明细暂未提供/).length).toBeGreaterThan(0)
  expect(screen.getByText('报价单编号')).toBeTruthy()
  expect(screen.queryByText('未确认字段')).toBeNull()
  expect(screen.queryByText('submitted')).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '订单与交付' }))
  fireEvent.click(await screen.findByRole('tab', { name: '交付跟进' }))
  expect(await screen.findByRole('heading', { name: '交付跟进记录' })).toBeTruthy()
  expect(screen.getByText(/交付跟进明细暂未提供/)).toBeTruthy()
  expect(screen.queryByText(/PO-MINE/)).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '采购订单' }))
  fireEvent.click(await screen.findByRole('button', { name: /PO-MINE/ }))
  expect(await screen.findByRole('button', { name: '新增跟进' })).toBeTruthy()
})

it('我的工作台快捷办理可发起新建请购，并可从待办定位到对应业务台账', async () => {
  const write = vi.fn(async () => undefined)
  render(<ProcurementCenter t={t} source={source} dashboardSource={dashboardSource()} access={async () => access} write={write} />)
  expect(await screen.findByRole('region', { name: '快捷办理' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /^新建请购/ }))
  const dialog = within(await screen.findByRole('dialog', { name: /新建请购/ }))
  fireEvent.click(dialog.getByRole('button', { name: '取消' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  fireEvent.click(await screen.findByRole('button', { name: /PO-MINE/ }))
  fireEvent.click(await screen.findByRole('button', { name: '在采购订单台账中查看' }))
  expect((await screen.findByRole('tab', { name: '订单与交付' })).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByLabelText('搜索采购订单')).toHaveProperty('value', 'PO-MINE')
  expect(await screen.findByRole('button', { name: /PO-MINE/ })).toBeTruthy()
})
