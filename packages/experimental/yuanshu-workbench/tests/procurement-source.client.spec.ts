// @vitest-environment jsdom
/** 采购数据层测试：多页完整性、授权转发、租户变化及台账矛盾，不依赖真实网络。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createProcurementSource, parseLedger, parseOrder } from '../src/client/modules/procurement-center/source.ts'

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals() })
const rawOrder = (id: number) => ({ id, code: `PO-${id}`, total_amount: '12.34', is_overdue: false })

it('逐页读取后台关键词匹配的全部订单，禁止把第一页当作全量', async () => {
  const read = vi.fn(async (_: string, params: Readonly<Record<string, string>>) => ({
    total: 51, items: params.page === '1' ? Array.from({ length: 50 }, (_, i) => rawOrder(i + 1)) : [rawOrder(51)],
  }))
  const result = await createProcurementSource(read).orders('采购检索', new AbortController().signal)
  expect(result.state).toBe('ready')
  if (result.state === 'ready') expect(result.data.items).toHaveLength(51)
  expect(read).toHaveBeenCalledTimes(2)
  expect(read.mock.calls[1]?.[1]).toMatchObject({ keyword: '采购检索', page: '2', page_size: '50' })
})

it('重复页、总数变化、无总数均返回失败，而不是发布部分统计', async () => {
  const signal = new AbortController().signal
  expect((await createProcurementSource(async () => ({ total: 2, items: [rawOrder(1)] })).orders('', signal)).state).toBe('failure')
  const read = vi.fn().mockResolvedValueOnce({ total: 2, items: [rawOrder(1)] }).mockResolvedValueOnce({ total: 3, items: [rawOrder(2)] })
  expect((await createProcurementSource(read).orders('', signal)).state).toBe('failure')
  expect((await createProcurementSource(async () => ({ items: [] })).orders('', signal)).state).toBe('failure')
})

it('汇总小于返回明细时隐藏受影响指标，合法零值保留', () => {
  const result = parseLedger({ summary: { pr_count: 0, pr_pending_count: 0, po_count: 3, po_total: 1200,
    pending_payment: 0 }, requisitions: [{}], purchase_orders: [{}] })
  expect(result).toMatchObject({ inconsistent: true, pendingRequests: undefined, orderCount: 3, orderAmount: 1200, pendingPayment: 0 })
  expect(parseOrder({ id: 1, total_amount: null }).amount).toBeUndefined()
  expect(() => parseLedger({})).toThrow()
})

it('通过同源只读代理转发员工与租户，403独立降级，切换身份后丢弃旧响应', async () => {
  localStorage.setItem('workbench-client-token', 'employee-test')
  localStorage.setItem('yuanshu-active-tenant', '3')
  const fetcher = vi.fn(async () => new Response('', { status: 403 }))
  vi.stubGlobal('fetch', fetcher)
  const result = await createProcurementSource().orders('供应商', new AbortController().signal)
  expect(result.state).toBe('denied')
  expect(fetcher).toHaveBeenCalledWith(expect.stringContaining('/yuanshu-workbench/data-query?'), expect.objectContaining({
    headers: { authorization: 'Bearer employee-test', 'X-Active-Tenant': '3' }, cache: 'no-store',
  }))
  vi.stubGlobal('fetch', async () => {
    localStorage.setItem('yuanshu-active-tenant', '4')
    return Response.json({ data: { total: 0, items: [] } })
  })
  expect((await createProcurementSource().orders('', new AbortController().signal)).state).toBe('failure')
})
