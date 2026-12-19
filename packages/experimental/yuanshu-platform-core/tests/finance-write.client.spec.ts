/** 财务写操作纯逻辑测试：付款申请写目标、状态与权限边界、字段预填与请求体校验。 */
import { describe, expect, it } from 'vitest'
import { financeQueue } from '../src/client/modules/finance-center/finance-queue-viewmodel.ts'
import { financeLedger } from '../src/client/modules/finance-center/finance-ledger-viewmodel.ts'
import { canRecordPaymentReceipt, FINANCE_WRITE_PERMISSIONS, financePaymentActionView,
  recordPaymentReceiptAction } from '../src/client/modules/finance-center/finance-write.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import type { PersonalAccess } from '../src/client/shared/personal-identity.ts'

const FULL_ACCESS: PersonalAccess = {
  state: 'ready', userId: 7, permissions: [FINANCE_WRITE_PERMISSIONS.recordPaymentReceipt],
}

function snapshot(): FinanceSnapshot {
  return {
    projects: { state: 'ready', rows: [] },
    contracts: { state: 'ready', rows: [{ id: 10, code: 'CT-1', status: 'active', total_amount: '100000' }] },
    invoices: { state: 'ready', rows: [{ id: 20, invoice_no: 'INV-1', payment_status: 'unpaid', invoice_amount: '50000' }] },
    requests: { state: 'ready', rows: [
      { id: 30, code: 'PR-1', status: 'pending', apply_amount: '50000', currency: 'CNY', payment_type: 'purchase' },
      { id: 31, code: 'PR-2', status: 'approved', apply_amount: '20000', paid_amount: '5000', currency: 'CNY' },
      { id: 32, code: 'PR-3', status: 'approved', apply_amount: '8000' },
      { id: 'PR-BAD', code: 'PR-4', status: 'approved', apply_amount: '100' },
      { id: 34, code: 'PR-5', apply_amount: '100' },
      { id: 35, code: 'PR-6', status: 'paid', apply_amount: '100' },
    ] },
  }
}

function boardFor(data: FinanceSnapshot) {
  return financeBoard(data, new Date('2026-12-18T02:00:00+08:00'))
}

describe('财务写操作', () => {
  it('队列与台账为付款申请保留编号、状态与金额，其他单据不带写目标', () => {
    const data = snapshot()
    const board = boardFor(data)
    const queue = financeQueue({ board, snapshot: data, month: '2026-12', mode: 'month',
      now: new Date('2026-12-18T02:00:00+08:00') })
    const pending = queue.items.find(item => item.id === 'payment-pending:30')
    expect(pending?.payment).toEqual({ recordId: 30, code: 'PR-1', status: 'pending',
      applyAmount: 50000 })
    const approved = queue.items.find(item => item.id === 'payment-approved:31')
    expect(approved?.payment).toEqual({ recordId: 31, code: 'PR-2', status: 'approved',
      applyAmount: 20000, paidAmount: 5000 })
    const invalidId = queue.items.find(item => item.id === 'payment-approved:PR-BAD')
    expect(invalidId?.payment).toMatchObject({ status: 'approved', code: 'PR-4' })
    expect(invalidId?.payment?.recordId).toBeUndefined()
    const ledger = financeLedger(board)
    const request = ledger.items.find(item => item.id === 'request:31')
    expect(request?.payment).toEqual({ recordId: 31, code: 'PR-2', status: 'approved',
      applyAmount: 20000, paidAmount: 5000 })
    expect(ledger.items.find(item => item.id === 'contract:10')?.payment).toBeUndefined()
    expect(ledger.items.find(item => item.id === 'invoice:20')?.payment).toBeUndefined()
  })

  it('已审批且编号有效的付款申请构造登记付款动作，只暴露已确认字段并校验真实金额', () => {
    const target = { recordId: 31, code: 'PR-2', status: 'approved', applyAmount: 20000, paidAmount: 5000 }
    expect(canRecordPaymentReceipt(target)).toBe(true)
    expect(canRecordPaymentReceipt({ ...target, status: 'pending' })).toBe(false)
    expect(canRecordPaymentReceipt({ ...target, recordId: undefined })).toBe(false)
    const action = recordPaymentReceiptAction(target)
    expect(action).toMatchObject({
      title: '登记付款 · 付款申请 PR-2',
      permission: 'shaoshi.business.finance.payments:update',
      path: '/api/v1/apps/shaoshi/payment-requests/31/receipts',
      method: 'POST',
      initialValues: { amount: '20000' },
    })
    expect(action.fields.map(field => field.name)).toEqual(['amount', 'paid_at', 'bank_reference', 'evidence_note'])
    expect(action.buildBody({ amount: '20000', paid_at: '2026-12-19', bank_reference: 'BANK-001',
      evidence_note: '银行流水核对一致' })).toEqual({ amount: 20000, paid_at: '2026-12-19',
      bank_reference: 'BANK-001', evidence_note: '银行流水核对一致' })
    expect(action.buildBody({ amount: '12.5', paid_at: '', bank_reference: '  ', evidence_note: '' }))
      .toEqual({ amount: 12.5 })
    for (const invalid of ['', '0', '-1', 'abc']) {
      expect(() => action.buildBody({ amount: invalid })).toThrow(/付款金额/u)
    }
  })

  it('记录缺少编号、状态不合适或权限不可核实时不提供写动作并说明边界', () => {
    const approved = { recordId: 31, code: 'PR-2', status: 'approved', applyAmount: 20000 }
    expect(financePaymentActionView(undefined, FULL_ACCESS)).toEqual({})
    expect(financePaymentActionView({ ...approved, recordId: undefined }, FULL_ACCESS))
      .toEqual({ hint: '该付款申请记录缺少有效编号，暂不能登记付款。' })
    expect(financePaymentActionView({ ...approved, status: undefined }, FULL_ACCESS))
      .toEqual({ hint: '该付款申请状态无法确认，暂不能登记付款。' })
    expect(financePaymentActionView({ ...approved, status: 'pending' }, FULL_ACCESS))
      .toEqual({ hint: '待审批的付款申请在审批通过后才能登记付款。' })
    expect(financePaymentActionView({ ...approved, status: 'paid' }, FULL_ACCESS))
      .toEqual({ hint: '仅已审批待付款的付款申请可登记付款，当前状态不提供该操作。' })
    const denied: PersonalAccess = { state: 'ready', userId: 7, permissions: [] }
    expect(financePaymentActionView(approved, denied))
      .toEqual({ hint: '当前账号未授予登记付款操作权限，或权限信息无法核实。' })
    expect(financePaymentActionView(approved, { state: 'failure' }))
      .toEqual({ hint: '当前账号未授予登记付款操作权限，或权限信息无法核实。' })
    expect(financePaymentActionView(approved, FULL_ACCESS).action?.path)
      .toBe('/api/v1/apps/shaoshi/payment-requests/31/receipts')
  })
})
