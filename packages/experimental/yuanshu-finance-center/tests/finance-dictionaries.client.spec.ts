// @vitest-environment jsdom
/** 财务字典回归：读取后台字段字典，并在工作台、台账、明细卡片与财务分析中替换英文枚举编码。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createFinanceSource } from '../src/client/modules/finance-center/source.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { financeQueue } from '../src/client/modules/finance-center/finance-queue-viewmodel.ts'
import { financeLedger } from '../src/client/modules/finance-center/finance-ledger-viewmodel.ts'
import { financeDetailCards } from '../src/client/modules/finance-center/finance-cards-viewmodel.ts'
import { financeAnalysisView } from '../src/client/modules/finance-center/finance-analysis-viewmodel.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('读取后台字典并用于待办、台账、明细卡片与财务分析标签', async () => {
  localStorage.setItem('workbench-client-token', 'employee')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
  const labels: Readonly<Record<string, readonly { readonly value: string; readonly label: string }[]>> = {
    ss_invoice_type: [{ value: 'vat_special', label: '增值税专票' }],
    ss_payment_type: [{ value: 'progress', label: '进度款' }],
    shaoshi_payment_status_2: [{ value: 'unpaid', label: '未付款' }],
    ss_payment_request_status: [{ value: 'pending', label: '待审批' }],
    ss_init_admin_11_main_contract_type: [{ value: 'purchase', label: '采购' }],
    shaoshi_canonical_status: [{ value: 'active', label: '履行中' }],
  }
  const fetcher = vi.fn(async (url: string) => {
    const code = url.split('/').at(-1) ?? ''
    return Response.json({ code: 200, data: labels[code] ?? [] })
  })
  vi.stubGlobal('fetch', fetcher)
  const source = createFinanceSource({
    projects: async () => [],
    read: vi.fn(async (resource: string) => resource === 'invoices'
      ? { items: [{ id: 20, invoice_no: 'INV-1', invoice_amount: '500', remaining_amount: '500', payment_status: 'unpaid', invoice_type: 'vat_special', invoice_date: '2026-12-01' }], total: 1 }
      : resource === 'contracts'
        ? { items: [{ id: 10, code: 'CT-1', status: 'active', contract_type: 'purchase', total_amount: '1000', created_at: '2026-12-01' }], total: 1 }
        : resource === 'payment-requests'
          ? { items: [{ id: 30, code: 'PR-1', status: 'pending', apply_amount: '200', payment_type: 'progress', created_at: '2026-12-01' }], total: 1 }
          : { items: [], total: 0 }),
  })
  const snapshot = await source(new AbortController().signal)
  expect(snapshot.dictionaries?.ss_invoice_type.vat_special).toBe('增值税专票')
  expect(fetcher.mock.calls.some(call => call[0] === '/yuanshu-workbench/dicts/ss_invoice_type')).toBe(true)

  const board = financeBoard(snapshot, new Date('2026-12-18T02:00:00+08:00'))
  const queue = financeQueue({
    board, snapshot, month: '2026-12', mode: 'month', now: new Date('2026-12-18T02:00:00+08:00'),
  })
  expect(queue.items.find(item => item.kind === 'invoice-unpaid')?.fields)
    .toContainEqual({ label: '发票类型', value: '增值税专票' })
  expect(queue.items.find(item => item.kind === 'payment-pending')?.fields)
    .toContainEqual({ label: '付款类型', value: '进度款' })

  const ledger = financeLedger(board)
  expect(ledger.items.find(item => item.kind === 'contract')?.status).toBe('履行中')
  expect(ledger.items.find(item => item.kind === 'invoice')?.fields)
    .toContainEqual({ label: '发票类型', value: '增值税专票' })
  expect(financeDetailCards(board, 'invoices')[0]?.fields)
    .toContainEqual({ label: '发票类型', value: '增值税专票' })

  const analysis = financeAnalysisView(board)
  expect(analysis.distributions.find(item => item.id === 'contractStatuses')?.groups)
    .toContainEqual({ key: 'active', label: '履行中', count: 1 })
  expect(analysis.distributions.find(item => item.id === 'requestTypes')?.groups[0]?.label).toBe('进度款')
})
