/** 财务待办贡献测试：提交付款申请与未付款发票等队列事项，受限时不输出伪造事项，跳转目标为财务工作台。 */
import { expect, it } from 'vitest'
import { createFinanceMyWorkContribution } from '../src/client/modules/finance-center/finance-my-work.ts'
import { createFinanceMyWorkSource } from '../src/client/modules/finance-center/finance-my-work-source.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'

const snapshot: FinanceSnapshot = {
  projects: { state: 'ready', rows: [] },
  contracts: { state: 'ready', rows: [] },
  invoices: { state: 'ready', rows: [
    { id: 1, invoice_no: 'INV-1', payment_status: 'unpaid', invoice_amount: 100 },
  ] },
  requests: { state: 'ready', rows: [
    { id: 2, code: 'PAY-1', status: 'pending', apply_amount: 50, created_at: '2026-12-20' },
  ] },
}
const now = () => new Date('2026-12-24T12:00:00+08:00')

it('提交财务待办队列并指向财务工作台', async () => {
  const source = createFinanceMyWorkContribution(async () => snapshot, now)
  expect(source.panelId).toBe('yuanshu-finance-center')
  expect(source.openLabel).toBe('打开财务工作台')
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  const titles = result.items.map(item => item.title)
  expect(titles).toContain('付款申请 PAY-1')
  expect(titles).toContain('发票 INV-1')
  expect(result.summary).toContain('2 项')
})

it('核心来源全部受限或失败时返回对应状态且不输出待办', async () => {
  const denied: FinanceSnapshot = {
    projects: { state: 'denied' }, contracts: { state: 'denied' },
    invoices: { state: 'denied' }, requests: { state: 'denied' },
  }
  const deniedResult = await createFinanceMyWorkContribution(async () => denied, now).load(new AbortController().signal)
  expect(deniedResult.state).toBe('denied')
  expect(deniedResult.items).toEqual([])
  expect(deniedResult.deniedText).toContain('无权查看财务待办')

  const mixed: FinanceSnapshot = {
    projects: { state: 'ready', rows: [] }, contracts: { state: 'ready', rows: [] },
    invoices: { state: 'failure' }, requests: { state: 'denied' },
  }
  const failureResult = await createFinanceMyWorkContribution(async () => mixed, now).load(new AbortController().signal)
  expect(failureResult.state).toBe('failure')
  expect(failureResult.items).toEqual([])
})

it('轻量数据源只读取付款申请与发票，不触发项目预算与工资明细读取', async () => {
  const requested: string[] = []
  const source = createFinanceMyWorkSource(async (resource) => {
    requested.push(resource)
    return { items: [], total: 0 }
  })
  const snapshot = await source(new AbortController().signal)
  expect(requested.sort()).toEqual(['invoices', 'payment-requests'])
  expect(snapshot.requests).toEqual({ state: 'ready', rows: [] })
  expect(snapshot.projects).toEqual({ state: 'ready', rows: [] })
  expect(snapshot.expenditure).toBeUndefined()
})
