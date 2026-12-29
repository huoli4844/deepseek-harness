// @vitest-environment jsdom
/** 财务登记付款流程验证：预填、二次确认、失败保留输入、成功刷新、权限与缺失编号边界，不联网。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: () => null }))(),
    (async () => ({ RoleBusinessFlow: () => null }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { FinanceCenter } from '../src/client/modules/finance-center/FinanceCenter.tsx'
import { FinanceScreen } from '../src/client/modules/finance-center/FinanceScreen.tsx'
import { financeQueue } from '../src/client/modules/finance-center/finance-queue-viewmodel.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { BusinessWriteError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { FINANCE_WRITE_PERMISSIONS } from '../src/client/modules/finance-center/finance-write.ts'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) =>
  Object.entries(params ?? {}).reduce((value, [name, item]) => value.replaceAll(`{${name}}`, String(item)), strings[key] ?? key)
const FULL_ACCESS: PersonalAccess = {
  state: 'ready', userId: 7, permissions: [FINANCE_WRITE_PERMISSIONS.recordPaymentReceipt],
}
const ALL_WRITE_ACCESS: PersonalAccess = {
  state: 'ready', userId: 7, permissions: [
    FINANCE_WRITE_PERMISSIONS.invoiceCreate, FINANCE_WRITE_PERMISSIONS.invoiceUpdate,
    FINANCE_WRITE_PERMISSIONS.budgetCreate, FINANCE_WRITE_PERMISSIONS.budgetUpdate,
  ],
}
const DENIED_ACCESS: PersonalAccess = { state: 'ready', userId: 7, permissions: [] }

function snapshot(): FinanceSnapshot {
  return {
    projects: { state: 'ready', rows: [] },
    contracts: { state: 'ready', rows: [{ id: 10, code: 'CT-1', status: 'active', total_amount: '100000' }] },
    invoices: { state: 'ready', rows: [{ id: 20, invoice_no: 'INV-1', payment_status: 'unpaid', invoice_amount: '50000' }] },
    requests: { state: 'ready', rows: [
      { id: 30, code: 'PR-1', status: 'pending', apply_amount: '50000', currency: 'CNY', payment_date: '2026-12-15' },
      { id: 31, code: 'PR-2', status: 'approved', apply_amount: '20000', paid_amount: '5000', currency: 'CNY', payment_date: '2026-12-18' },
      { id: 'PR-BAD', code: 'PR-4', status: 'approved', apply_amount: '100', payment_date: '2026-12-20' },
      { id: 34, code: 'PR-5', apply_amount: '100', payment_date: '2026-12-21' },
    ] },
  }
}

afterEach(cleanup)

it('登记付款经二次确认提交白名单写接口，失败保留输入、成功回执后重新读取财务数据', async () => {
  const source = vi.fn(async () => snapshot())
  const write = vi.fn()
    .mockRejectedValueOnce(new BusinessWriteError(403, '当前账号没有该操作的权限'))
    .mockResolvedValueOnce({ id: 1, request_id: 'req-1' })
  render(<FinanceCenter t={t} source={source} access={async () => FULL_ACCESS} write={write} />)
  fireEvent.click(await screen.findByRole('button', { name: /^付款申请 PR-2/ }))
  fireEvent.click(await screen.findByRole('button', { name: '登记付款' }))
  const dialog = within(await screen.findByRole('dialog', { name: /登记付款/ }))
  expect(dialog.getByLabelText(/付款金额/)).toHaveProperty('value', '20000')
  fireEvent.change(dialog.getByLabelText(/付款日期/), { target: { value: '2026-12-19' } })
  fireEvent.change(dialog.getByLabelText('银行回单号'), { target: { value: 'BANK-001' } })
  fireEvent.change(dialog.getByLabelText('依据备注'), { target: { value: '银行流水核对一致' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  expect(dialog.getByText('2026-12-19')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: '确认登记付款' }))
  expect((await dialog.findByRole('alert')).textContent).toContain('当前账号没有该操作的权限')
  expect(write).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/payment-requests/31/receipts', 'POST', {
    amount: 20000, paid_at: '2026-12-19', bank_reference: 'BANK-001', evidence_note: '银行流水核对一致',
  })
  expect(source).toHaveBeenCalledTimes(1)
  fireEvent.click(dialog.getByRole('button', { name: '返回修改' }))
  expect(dialog.getByLabelText(/付款金额/)).toHaveProperty('value', '20000')
  expect(dialog.getByLabelText('银行回单号')).toHaveProperty('value', 'BANK-001')
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认登记付款' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(dialog.getByText('付款回执已登记，正在重新读取财务数据。')).toBeTruthy()
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
})

it('首页快捷办理前置待登记付款入口，点击后进入编辑确认弹窗', async () => {
  render(<FinanceCenter t={t} source={async () => snapshot()} access={async () => FULL_ACCESS} write={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: '登记付款 · 付款申请 PR-2' }))
  const dialog = within(await screen.findByRole('dialog', { name: /登记付款/ }))
  expect(dialog.getByLabelText(/付款金额/)).toHaveProperty('value', '20000')
  expect(dialog.getByRole('button', { name: '下一步：确认提交' })).toBeTruthy()
})

it('权限不足或状态不合适时不显示写按钮并说明边界', async () => {
  render(<FinanceCenter t={t} source={async () => snapshot()} access={async () => DENIED_ACCESS} write={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: /^付款申请 PR-2/ }))
  expect(await screen.findByText('当前账号未授予登记付款操作权限，或权限信息无法核实。')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登记付款' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^付款申请 PR-1/ }))
  expect(await screen.findByText('待审批的付款申请在审批通过后才能登记付款。')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登记付款' })).toBeNull()
})

function invoiceBudgetSnapshot(): FinanceSnapshot {
  return {
    projects: { state: 'ready', rows: [{
      code: 'P1', name: '项目甲', managerName: '张工', startDate: '2026-01-01', endDate: '2026-12-31',
      budget: { amount: 10000n, categories: new Map([['材料', 10000n]]), committed: null, forecast: null,
        entries: [{ id: 9, category: '材料', budget_amount: '10000', budget_type: 'direct', remark: '初始' }] },
      cost: { amount: 5000n, costs: [] },
    }] },
    contracts: { state: 'ready', rows: [] },
    invoices: { state: 'ready', rows: [
      { id: 20, invoice_no: 'INV-1', payment_status: 'unpaid', invoice_amount: '50000',
        contract_id: '10', invoice_date: '2026-12-20' },
    ] },
    requests: { state: 'ready', rows: [] },
  }
}

it('发票支持新建与更新，经二次确认写入并刷新财务数据', async () => {
  const source = vi.fn(async () => invoiceBudgetSnapshot())
  const write = vi.fn(async () => undefined)
  render(<FinanceCenter t={t} source={source} access={async () => ALL_WRITE_ACCESS} write={write} />)
  fireEvent.click(await screen.findByRole('tab', { name: '单据台账' }))
  fireEvent.click(screen.getByRole('tab', { name: '发票' }))
  fireEvent.click(await screen.findByRole('button', { name: /^发票 INV-1/ }))
  fireEvent.click(await screen.findByRole('button', { name: '更新发票' }))
  const update = within(await screen.findByRole('dialog', { name: /更新发票/ }))
  expect(update.getByLabelText<HTMLInputElement>(/发票编号/).value).toBe('INV-1')
  expect(update.getByLabelText<HTMLInputElement>(/发票金额/).value).toBe('50000')
  fireEvent.change(update.getByLabelText(/发票金额/), { target: { value: '52000' } })
  fireEvent.click(update.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(update.getByRole('button', { name: '确认更新发票' }))
  expect(await update.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenNthCalledWith(1, '/api/v1/apps/shaoshi/invoices/20', 'PUT',
    expect.objectContaining({ invoice_no: 'INV-1', invoice_amount: 52000 }))
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
  fireEvent.click(update.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  fireEvent.click(await screen.findByRole('button', { name: '新建发票' }))
  const create = within(await screen.findByRole('dialog', { name: /新建发票/ }))
  fireEvent.change(create.getByLabelText(/发票编号/), { target: { value: 'INV-2' } })
  fireEvent.change(create.getByLabelText(/发票金额/), { target: { value: '100' } })
  fireEvent.click(create.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(create.getByRole('button', { name: '确认创建发票' }))
  expect(await create.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenNthCalledWith(2, '/api/v1/apps/shaoshi/invoices', 'POST',
    expect.objectContaining({ invoice_no: 'INV-2', invoice_amount: 100 }))
})

it('项目预算支持新增与逐项更新，经二次确认写入并刷新财务数据', async () => {
  const source = vi.fn(async () => invoiceBudgetSnapshot())
  const write = vi.fn(async () => undefined)
  render(<FinanceCenter t={t} source={source} access={async () => ALL_WRITE_ACCESS} write={write} />)
  fireEvent.click(await screen.findByRole('tab', { name: '项目预算与成本' }))
  expect(await screen.findByRole('button', { name: /项目 项目甲/ })).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: '新增预算' }))
  const create = within(await screen.findByRole('dialog', { name: /新增项目预算/ }))
  fireEvent.change(create.getByLabelText(/预算分类/), { target: { value: '人工' } })
  fireEvent.change(create.getByLabelText(/预算金额/), { target: { value: '5000' } })
  fireEvent.click(create.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(create.getByRole('button', { name: '确认新增预算' }))
  expect(await create.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenNthCalledWith(1, '/api/v1/apps/shaoshi/projects/P1/budgets', 'POST',
    expect.objectContaining({ category: '人工', budget_amount: 5000 }))
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
  fireEvent.click(create.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  fireEvent.click(await screen.findByRole('button', { name: '编辑预算' }))
  const edit = within(await screen.findByRole('dialog', { name: /更新项目预算/ }))
  expect(edit.getByLabelText<HTMLInputElement>(/预算分类/).value).toBe('材料')
  fireEvent.change(edit.getByLabelText(/备注/), { target: { value: '调整说明' } })
  fireEvent.click(edit.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(edit.getByRole('button', { name: '确认更新预算' }))
  expect(await edit.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenNthCalledWith(2, '/api/v1/apps/shaoshi/projects/P1/budgets/9', 'PUT',
    expect.objectContaining({ category: '材料', budget_amount: 10000, remark: '调整说明' }))
})

it('付款申请台账对已审批记录提供登记付款，缺失编号或状态无法确认的记录不提供入口', async () => {
  const data = snapshot()
  const board = financeBoard(data, new Date('2026-12-18T02:00:00+08:00'))
  const queue = financeQueue({ board, snapshot: data, month: '2026-12', mode: 'month',
    now: new Date('2026-12-18T02:00:00+08:00') })
  const requestWrite = vi.fn()
  const view = render(<FinanceScreen board={board} loading={false} onDetails={() => {}}
    queue={queue} access={FULL_ACCESS} onRequestWrite={requestWrite} />)
  fireEvent.click(screen.getByRole('tab', { name: '单据台账' }))
  fireEvent.click(screen.getByRole('tab', { name: '付款申请' }))
  fireEvent.click(screen.getByRole('button', { name: /^付款申请 PR-2/ }))
  fireEvent.click(screen.getByRole('button', { name: '登记付款' }))
  expect(requestWrite).toHaveBeenCalledTimes(1)
  expect(requestWrite.mock.calls[0]?.[0]).toMatchObject({
    path: '/api/v1/apps/shaoshi/payment-requests/31/receipts', method: 'POST',
  })
  fireEvent.click(screen.getByRole('button', { name: /^付款申请 PR-1/ }))
  expect(screen.queryByRole('button', { name: '登记付款' })).toBeNull()
  expect(screen.getByText('待审批的付款申请在审批通过后才能登记付款。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /^付款申请 PR-4/ }))
  expect(screen.queryByRole('button', { name: '登记付款' })).toBeNull()
  expect(screen.getByText('该付款申请记录缺少有效编号，暂不能登记付款。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /^付款申请 PR-5/ }))
  expect(screen.queryByRole('button', { name: '登记付款' })).toBeNull()
  expect(screen.getByText('该付款申请状态无法确认，暂不能登记付款。')).toBeTruthy()
  view.unmount()
  render(<FinanceScreen board={board} loading={false} onDetails={() => {}} queue={queue} access={FULL_ACCESS} />)
  fireEvent.click(screen.getByRole('tab', { name: '单据台账' }))
  fireEvent.click(screen.getByRole('tab', { name: '付款申请' }))
  fireEvent.click(screen.getByRole('button', { name: /^付款申请 PR-2/ }))
  expect(screen.queryByRole('button', { name: '登记付款' })).toBeNull()
})
