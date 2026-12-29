// @vitest-environment jsdom
/** 采购中心界面测试：页签切换、分析下钻、拒绝降级和异步切换，不调用真实后台。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProcurementCenter } from '../src/client/modules/procurement-center/index.ts'
import { procurementZh } from '../src/client/modules/procurement-center/procurement-locales.ts'
import { purchaseBoardZh } from '../src/client/modules/procurement-center/dashboard-locales.ts'
import { createProcurementSource } from '../src/client/modules/procurement-center/source.ts'

vi.mock('../src/client/charts/ChartView.tsx', () => ({ ChartView: () => null }))
vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({
  RoleBusinessFlow: ({ role }: { readonly role: string }) => <div data-testid="role-business-flow">{role}</div>,
}))
afterEach(cleanup)
const strings: Readonly<Record<string, string>> = { ...procurementZh, ...purchaseBoardZh }
const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce<string>(
  (message, [name, value]) => message.replace(`{${name}}`, String(value)), strings[key] ?? key)
const access = async () => ({ state: 'ready' as const, userId: 7, permissions: [] })

function source() {
  return createProcurementSource(async (resource, params) => resource === 'procurement-ledger'
    ? { summary: { pr_count: 2, pr_pending_count: 1, po_count: 1, po_total: 200,
      received_total: 100, paid_total: 80, pending_payment: 120 } }
    : { total: 1, items: [{ id: 1, code: params.keyword || 'PO-TEST', supplier_name: '测试供应商', total_amount: 200,
      is_overdue: true, delay_days: 2, order_date: '2026-12-01', promised_date: '2026-12-02' }] })
}

it('采购工作台提供业务流程视图并加载采购流程图谱', async () => {
  render(<ProcurementCenter t={t} source={source()} dashboardSource={async () => {}} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '业务流程' }))
  expect((await screen.findByTestId('role-business-flow')).textContent).toBe('procurement')
})

it('采购分析展示年度综合卡片和全局概览，不显示订单关键词和期间选择', async () => {
  const input = source(), orders = vi.spyOn(input, 'orders')
  render(<ProcurementCenter t={t} source={input} dashboardSource={async () => {}} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '采购分析' }))
  await screen.findByRole('region', { name: '采购全局概览' })
  expect(screen.queryByRole('button', { name: '综合面板' })).toBeNull()
  expect(screen.queryByRole('button', { name: '订单执行' })).toBeNull()
  expect(screen.queryByLabelText('订单关键词')).toBeNull()
  expect(screen.queryByLabelText('采购趋势视角')).toBeNull()
  expect(orders).not.toHaveBeenCalled()
})

it('某一模块受限时不隐藏其余区域，缺失统计显示占位而不是零', async () => {
  render(<ProcurementCenter t={t} source={{
    ledger: async () => ({ state: 'denied' }), orders: async () => ({ state: 'ready', data: { total: 0, items: [] } }),
  }} dashboardSource={async () => {}} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '采购分析' }))
  expect(await screen.findByText('登录状态或采购查询权限需要核对，请重新登录或联系管理员。')).toBeTruthy()
  expect(screen.getAllByText('— — —').length).toBeGreaterThan(0)
})

it('采购分析使用全局数据且可下钻，详情关闭后保留面板', async () => {
  render(<ProcurementCenter t={t} source={source()} access={access} dashboardSource={async (_signal, publish) => {
    publish({ orders: { state: 'ready', data: [] }, details: { state: 'ready', data: [] },
      requisitions: { state: 'ready', data: [{ id: 1, code: 'PR-BOARD', status: 'pending', urgency: 'high',
        created_at: '2026-11-01T00:00:00Z' }] }, comparisons: { state: 'ready', data: [] },
      arrivals: { state: 'ready', data: [] }, suppliers: { state: 'ready', data: [] } })
  }} />)
  fireEvent.click(screen.getByRole('tab', { name: '采购分析' }))
  expect(await screen.findByText('本年度采购金额')).toBeTruthy()
  expect(screen.getByText('本年度采购金额')).toBeTruthy()
  expect(await screen.findByText('暂无符合口径的样本')).toBeTruthy()
  expect(screen.getByText('供应商资质到期汇总暂未开放，暂不展示数量。')).toBeTruthy()
  expect(screen.queryByLabelText('订单关键词')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /待审批 1/u }))
  expect(await screen.findByRole('dialog')).toBeTruthy()
  expect(screen.getByText('PR-BOARD')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  expect(screen.getByText('物料采购金额 TOP6')).toBeTruthy()
})

it('采购分析的风险项可跳到对应业务台账并按状态定位记录', async () => {
  render(<ProcurementCenter t={t} source={source()} access={access} dashboardSource={async (_signal, publish) => {
    publish({ orders: { state: 'ready', data: [] }, details: { state: 'ready', data: [] },
      requisitions: { state: 'ready', data: [{ id: 1, code: 'PR-AGING', status: 'pending', urgency: 'high',
        created_at: '2026-11-01T00:00:00Z' }] }, comparisons: { state: 'ready', data: [] },
      arrivals: { state: 'ready', data: [] },
      suppliers: { state: 'ready', data: [{ id: 11, name: '待准入供应商甲', code: 'SUP-A', admission_status: 'pending', status: 1 }] } })
  }} />)
  fireEvent.click(screen.getByRole('tab', { name: '采购分析' }))
  fireEvent.click(await screen.findByRole('button', { name: '供应商待准入 · 去台账' }))
  expect((await screen.findByRole('tab', { name: '供应商' })).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByLabelText('供应商档案状态筛选')).toHaveProperty('value', 'pending')
  expect(await screen.findByRole('button', { name: /待准入供应商甲/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '采购工作台' }))
  fireEvent.click(await screen.findByRole('tab', { name: '采购分析' }))
  fireEvent.click(await screen.findByRole('button', { name: '创建超三天仍待审批 · 去台账' }))
  expect((await screen.findByRole('tab', { name: '请购与寻源' })).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByLabelText('请购单状态筛选')).toHaveProperty('value', 'pending')
  expect(await screen.findByRole('button', { name: /PR-AGING/ })).toBeTruthy()
})
