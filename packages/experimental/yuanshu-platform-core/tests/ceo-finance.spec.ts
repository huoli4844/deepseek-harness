/** CEO 指标按完整授权项目的财务汇总计算；缺字段不补零。 */
import { expect, it, vi } from 'vitest'
import { loadCeoFinance } from '../src/ceo-finance.ts'

it('跨项目汇总合同、成本、付款，并按合同额加权计算毛利率', async () => {
  const request = vi.fn((url: URL) => Promise.resolve({ ok: true, json: async () => {
    if (url.pathname.endsWith('/projects')) return { code: 200, data: { total: 2,
      items: [{ code: 'A', status: 'active' }, { code: 'B', status: 'completed' }] } }
    return url.pathname.endsWith('/A/finance-summary')
      ? { code: 200, data: { budget_total: '200', contract_amount: 100,
        actual_cost: 70, paid_total: 20, gross_margin: 30 } }
      : { code: 200, data: { budget_total: 300, contract_amount: 300,
        actual_cost: 180, paid_total: 100, gross_margin: 120 } }
  } }))
  const result = await loadCeoFinance('https://example.test', {}, new AbortController().signal, request)
  expect(result).toEqual({ projectCount: 2, activeProjects: 1, completedProjects: 1,
    budgetTotal: 500, contractAmount: 400, actualCost: 250, grossMargin: 150,
    paidTotal: 120, grossMarginRate: 37.5 })
})

it('一个项目缺财务字段时对应总额留空', async () => {
  const request = vi.fn((url: URL) => Promise.resolve({ ok: true, json: async () =>
    url.pathname.endsWith('/projects') ? { code: 200, data: { total: 1, items: [{ code: 'A' }] } }
      : { code: 200, data: { contract_amount: 100, actual_cost: 80 } },
  }))
  const result = await loadCeoFinance('https://example.test', {}, new AbortController().signal, request)
  expect(result).toEqual({ projectCount: 1, contractAmount: 100, actualCost: 80 })
})

it('某项目财务接口失败时不把其他项目金额误作全局总额', async () => {
  const request = vi.fn((url: URL) => Promise.resolve(url.pathname.endsWith('/projects')
    ? { ok: true, json: async () => ({ code: 200, data: { total: 2, items: [{ code: 'A' }, { code: 'B' }] } }) }
    : url.pathname.endsWith('/A/finance-summary')
      ? { ok: true, json: async () => ({ code: 200, data: { contract_amount: 100, actual_cost: 80 } }) }
      : { ok: false, json: async () => ({}) }))
  const result = await loadCeoFinance('https://example.test', {}, new AbortController().signal, request)
  expect(result).toEqual({ projectCount: 2 })
})
