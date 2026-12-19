/** 财务明细卡片投影测试；验证枚举中文展示与金额格式化。 */
import { expect, it } from 'vitest'
import { financeDetailCards } from '../src/client/modules/finance-center/finance-cards-viewmodel.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'

function snapshot(): FinanceSnapshot {
  return {
    projects: { state: 'ready', rows: [] },
    contracts: { state: 'ready', rows: [{ id: 1, created_at: '2026-12-02', total_amount: '100', contract_type: 'sales', status: 'active' }] },
    invoices: { state: 'ready', rows: [{ id: 2, invoice_date: '2026-12-02', payment_status: 'unpaid', invoice_amount: '50' }] },
    requests: { state: 'ready', rows: [{ id: 3, status: 'pending', apply_amount: '20', payment_type: 'purchase', currency: 'CNY' }] },
  }
}

it('财务明细卡片翻译枚举并格式金额', () => {
  const board = financeBoard(snapshot(), new Date('2026-12-05T00:00:00Z'))
  const request = financeDetailCards(board, 'requests')[0]
  expect(request?.statusLabel).toBe('待审批')
  expect(request?.fields).toContainEqual({ label: '付款类型', value: '采购' })
  expect(request?.fields).toContainEqual({ label: '申请金额（元）', value: '20.00' })
  const contract = financeDetailCards(board, 'contracts')[0]
  expect(contract?.statusLabel).toBe('执行中')
  expect(contract?.fields).toContainEqual({ label: '合同类型', value: '销售' })
  const invoice = financeDetailCards(board, 'invoices')[0]
  expect(invoice?.statusLabel).toBe('未付款')
})
