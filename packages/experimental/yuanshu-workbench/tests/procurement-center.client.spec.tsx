// @vitest-environment jsdom
/** 采购中心界面测试：搜索、明细、拒绝降级和异步切换，不调用真实后台。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProcurementCenter } from '../src/client/modules/procurement-center/index.ts'
import { zh } from '../src/client/core/locales/locales.ts'
import { menuForRole } from '../src/client/core/position-menus.ts'
import { createProcurementSource } from '../src/client/modules/procurement-center/source.ts'

vi.mock('../src/client/app/page-api.ts', async original => ({
  ...await original<typeof import('../src/client/app/page-api.ts')>(), useWorkbenchPage: () => ({ selectView: vi.fn() }),
}))
afterEach(cleanup)
const strings: Readonly<Record<string, string>> = zh
const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce<string>(
  (message, [name, value]) => message.replace(`{${name}}`, String(value)), strings[key] ?? key)

function source() {
  return createProcurementSource(async (resource, params) => resource === 'procurement-ledger'
    ? { summary: { pr_count: 2, pr_pending_count: 1, po_count: 1, po_total: 200,
      received_total: 100, paid_total: 80, pending_payment: 120 } }
    : { total: 1, items: [{ id: 1, code: params.keyword || 'PO-TEST', supplier_name: '测试供应商', total_amount: 200,
      is_overdue: true, delay_days: 2, order_date: '2026-12-01', promised_date: '2026-12-02' }] })
}

it('采购中心加入业务应用的独立菜单，管理岗与采购岗均可见', () => {
  for (const role of ['executive', 'procurement'] as const) {
    expect(menuForRole(role).find(section => section.id === 'business')?.entries)
      .toContainEqual({ id: 'procurement-center', label: 'purchase.nav' })
  }
})

it('仅展示年度综合卡片，移除期间选择和订单执行入口', async () => {
  const input = source(), orders = vi.spyOn(input, 'orders')
  render(<ProcurementCenter t={t} source={input} dashboardSource={async () => {}} />)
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
  }} dashboardSource={async () => {}} />)
  expect(await screen.findByText('登录状态或采购查询权限需要核对，请重新登录或联系管理员。')).toBeTruthy()
  expect(screen.getAllByText('— — —').length).toBeGreaterThan(0)
})

it('默认打开综合面板，图表使用全局数据且可下钻，详情关闭后保留面板', async () => {
  render(<ProcurementCenter t={t} source={source()} dashboardSource={async (_signal, publish) => {
    publish({ orders: { state: 'ready', data: [] }, details: { state: 'ready', data: [] },
      requisitions: { state: 'ready', data: [{ id: 1, code: 'PR-BOARD', status: 'pending', urgency: 'high',
        created_at: '2026-11-01T00:00:00Z' }] }, comparisons: { state: 'ready', data: [] },
      arrivals: { state: 'ready', data: [] }, suppliers: { state: 'ready', data: [] } })
  }} />)
  expect(await screen.findByText('本年度采购金额')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '供应商管理' })).toBeNull()
  expect(screen.queryByRole('button', { name: '物料管理' })).toBeNull()
  expect(screen.queryByLabelText('采购趋势视角')).toBeNull()
  expect(screen.getByText('本年度采购金额')).toBeTruthy()
  expect(await screen.findByText('暂无符合口径的样本')).toBeTruthy()
  expect(screen.getByText('尚无全租户资质到期汇总能力，暂不展示数量。')).toBeTruthy()
  expect(screen.queryByLabelText('订单关键词')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /待审批 1/u }))
  expect(await screen.findByRole('dialog')).toBeTruthy()
  expect(screen.getByText('PR-BOARD')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  expect(screen.getByText('物料采购金额 TOP6')).toBeTruthy()
})
