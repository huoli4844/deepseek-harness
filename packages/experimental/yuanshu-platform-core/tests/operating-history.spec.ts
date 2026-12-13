/** 验证授权明细的月度汇总、缺项和独立降级。 */
import { expect, it } from 'vitest'
import { loadOperatingHistory } from '../src/operating-history.ts'

it('按入账日汇总成本，保留日期缺项，客户接口失败只影响对应序列', async () => {
  const request = async (url: URL) => {
    const rows = url.pathname.endsWith('/projects') ? [{ code: 'A', actual_start_date: '2024-02-01' }]
      : url.pathname.endsWith('/costs') ? [{ id: 1, trans_date: '2024-02-03', amount: '90' },
        { id: 2, trans_date: '2024-02-29', amount: 10 }, { id: 3, amount: 1000 }] : []
    return { ok: !url.pathname.endsWith('/customers'), json: async () => ({ code: '200',
      data: { list: rows, pagination: { total: String(rows.length) } } }) }
  }
  const data = await loadOperatingHistory('https://example.test', {}, new AbortController().signal, request)
  expect(data.costs).toEqual({ months: { '2024-02': 100 }, excluded: 1 })
  expect(data.customers).toBeNull()
  expect(data.projects?.months).toEqual({ '2024-02': 1 })
})
