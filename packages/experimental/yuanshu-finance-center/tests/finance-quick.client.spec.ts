/** 首页快捷办理投影测试：只根据真实队列与账号权限生成可执行入口，不伪造数量或按钮。 */
import { describe, expect, it } from 'vitest'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { financeQueue } from '../src/client/modules/finance-center/finance-queue-viewmodel.ts'
import { financeQuickActions } from '../src/client/modules/finance-center/finance-quick-viewmodel.ts'
import { FINANCE_WRITE_PERMISSIONS } from '../src/client/modules/finance-center/finance-write.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'

const PAYMENT_ACCESS: PersonalAccess = {
  state: 'ready', userId: 7, permissions: [FINANCE_WRITE_PERMISSIONS.recordPaymentReceipt],
}
const ALL_WRITE_ACCESS: PersonalAccess = {
  state: 'ready', userId: 7, permissions: [
    FINANCE_WRITE_PERMISSIONS.recordPaymentReceipt, FINANCE_WRITE_PERMISSIONS.invoiceCreate,
  ],
}

function queueWith(requests: FinanceSnapshot['requests']) {
  const data: FinanceSnapshot = {
    projects: { state: 'ready', rows: [] },
    contracts: { state: 'ready', rows: [] },
    invoices: { state: 'ready', rows: [] },
    requests,
  }
  const board = financeBoard(data, new Date('2026-12-18T02:00:00+08:00'))
  return financeQueue({ board, snapshot: data, month: '2026-12', mode: 'month', now: new Date('2026-12-18T02:00:00+08:00') })
}

describe('财务工作台快捷办理', () => {
  it('已审批且编号有效的付款申请生成登记付款入口与对应筛选', () => {
    const queue = queueWith({ state: 'ready', rows: [
      { id: 31, code: 'PR-2', status: 'approved', apply_amount: '20000', paid_amount: '5000', currency: 'CNY' },
      { id: 30, code: 'PR-1', status: 'pending', apply_amount: '50000', currency: 'CNY' },
    ] })
    const actions = financeQuickActions({ queue, access: PAYMENT_ACCESS })
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({
      key: 'payment', label: '待登记付款', value: '1 笔',
      actionLabel: '登记付款 · 付款申请 PR-2',
      filter: { filter: 'payments', focus: 'payment-approved' },
      filterLabel: '查看待登记付款',
    })
    expect(actions[0]?.action?.path).toBe('/api/v1/apps/shaoshi/payment-requests/31/receipts')
  })

  it('具备发票新建权限时提供新建发票入口，其余权限不生成按钮', () => {
    const queue = queueWith({ state: 'ready', rows: [] })
    const actions = financeQuickActions({ queue, access: ALL_WRITE_ACCESS })
    const invoice = actions.find(item => item.key === 'invoice')
    expect(invoice).toMatchObject({ actionLabel: '新建发票' })
    expect(invoice?.action).toMatchObject({ path: '/api/v1/apps/shaoshi/invoices', method: 'POST' })
    expect(financeQuickActions({ queue, access: PAYMENT_ACCESS }).some(item => item.key === 'invoice')).toBe(false)
  })

  it('付款申请未就绪时不显示零数量，权限未核实时不提供写按钮', () => {
    const denied = financeQuickActions({ queue: queueWith({ state: 'denied' }), access: PAYMENT_ACCESS })
    expect(denied[0]).toMatchObject({ value: '— — —', detail: '权限受限' })
    expect(denied[0]?.action).toBeUndefined()
    expect(denied[0]?.filter).toBeUndefined()
    const loading = financeQuickActions({ queue: queueWith({ state: 'ready', rows: [
      { id: 31, code: 'PR-2', status: 'approved', apply_amount: '20000', currency: 'CNY' },
    ] }), access: { state: 'loading' } })
    expect(loading[0]?.action).toBeUndefined()
    expect(loading[0]?.detail).toBe('正在核实当前账号权限，核实后可登记付款')
  })
})
