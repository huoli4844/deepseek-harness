/** 公司支出统计核对；验证日期、余额、币种、重复归集及不可用状态，不连接云端。 */
import { expect, it } from 'vitest'
import { expenditureBoard } from '../src/client/modules/finance-center/expenditure-viewmodel.ts'

it('按实际付款月份统计已付，按计划月份和批准余额统计待付，跨月记录不混入', () => {
  const result = expenditureBoard({ state: 'ready', rows: [
    { id: 1, status: 'paid', paid_at: '2026-12-03T00:00:00Z', payment_date: '2026-11-01', paid_amount: '100.25', currency: 'CNY', po_id: 1 },
    { id: 2, status: 'approved', payment_date: '2026-12-08', apply_amount: '200', paid_amount: '0', currency: 'CNY', po_id: 1 },
    { id: 3, status: 'paid', paid_at: '2026-11-01', paid_amount: '90', currency: 'CNY' },
    { id: 4, status: 'pending', apply_amount: '999', payment_date: '2026-12-01' },
    { id: 5, status: 'draft', apply_amount: '999' },
  ] }, undefined, '2026-12')
  expect(result.paid.amount).toBe(10025n)
  expect(result.pending.amount).toBe(20000n)
  expect(result.total).toBe(30025n)
  expect(result.categories).toEqual([{ name: '采购付款', paid: 10025n, pending: 20000n }])
  expect(result.exceptions.join()).toContain('待审批申请未计入')
})
it('付款日期不能用计划日期代替，缺失实际日期不发布虚假零支出', () => {
  const result = expenditureBoard({ state: 'ready', rows: [
    { id: 1, status: 'paid', payment_date: '2026-12-01', paid_amount: '100', currency: 'CNY' },
  ] }, undefined, '2026-12')
  expect(result.paid.amount).toBeUndefined()
  expect(result.total).toBeUndefined()
  expect(result.categories).toHaveLength(0)
})
it('未知币种、已付超过申请和部分付款不发布错误合计', () => {
  const result = expenditureBoard({ state: 'ready', rows: [
    { id: 1, status: 'paid', paid_at: '2026-12-01', paid_amount: '100', currency: 'USD' },
    { id: 2, status: 'approved', payment_date: '2026-12-01', apply_amount: '10', paid_amount: '20', currency: 'CNY' },
  ] }, undefined, '2026-12')
  expect(result.paid.amount).toBeUndefined()
  expect(result.pending.amount).toBeUndefined()
})
it('月份与自然半年全年边界一致，按北京时间处理月末付款', () => {
  const read = { state: 'ready', rows: [
    { id: 1, status: 'paid', paid_at: '2026-11-30T16:30:00Z', paid_amount: '10', currency: 'CNY' },
    { id: 2, status: 'paid', paid_at: '2026-06-01', paid_amount: '20', currency: 'CNY' },
  ] } as const
  expect(expenditureBoard(read, undefined, '2026-12').paid.amount).toBe(1000n)
  expect(expenditureBoard(read, undefined, '2026-12', 'half-year').paid.amount).toBe(1000n)
  expect(expenditureBoard(read, undefined, '2026-12', 'year').paid.amount).toBe(3000n)
})
it('工资仅显示核算参考不与付款重复相加，社保未知不编造金额', () => {
  const result = expenditureBoard({ state: 'ready', rows: [] }, {
    runs: { state: 'ready', rows: [{ id: 1, period: '2026-12', run_type: 'MONTHLY', status: 'CONFIRMED' }] },
    payroll: { state: 'ready', rows: [{ id: 2, run_id: 1, employee_id: 3, gross_cents: 100000, status: 'LOCKED' }] },
  }, '2026-12')
  expect(result.salary.amount).toBe(100000n)
  expect(result.total).toBe(0n)
  expect(result.salary.note).toContain('不计入支出合计')
  expect(expenditureBoard({ state: 'denied' }, undefined, '2026-12').paid.note).toBe('权限受限')
})

it('批准申请已发生部分付款时，不按最后时间伪造完整月度现金流，待付余额仍可核实', () => {
  const result = expenditureBoard({ state: 'ready', rows: [
    { id: 1, status: 'approved', paid_at: '2026-12-03', payment_date: '2026-12-31',
      paid_amount: '30', apply_amount: '100', currency: 'CNY' },
  ] }, undefined, '2026-12')
  expect(result.paid.amount).toBeUndefined()
  expect(result.pending.amount).toBe(7000n)
  expect(result.total).toBeUndefined()
})

it('工资源拒绝访问时不影响付款合计，也不会从其他表猜测工资', () => {
  const result = expenditureBoard({ state: 'ready', rows: [] }, {
    runs: { state: 'denied' }, payroll: { state: 'failure' },
  }, '2026-12')
  expect(result.salary.amount).toBeUndefined()
  expect(result.salary.note).toBe('权限受限')
  expect(result.total).toBe(0n)
})
