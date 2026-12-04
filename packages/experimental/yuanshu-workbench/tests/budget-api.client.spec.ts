// @vitest-environment jsdom
/** 验证后台明确返回零的空台账与缺失金额有不同含义。 */
import { afterEach, expect, it, vi } from 'vitest'
import { loadBudgets, loadCosts } from '../src/client/modules/business-modules/budget-api.ts'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('后台汇总为零且无明细时保留真实零值', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const summary = url.endsWith('/budgets')
      ? { budget_total: 0, committed_total: 0, forecast_total: 0 } : { total: 0 }
    return Response.json({ data: { summary, items: [] } })
  }))
  const signal = new AbortController().signal
  expect((await loadBudgets('P', signal)).amount).toBe(0n)
  expect((await loadCosts('P', signal)).amount).toBe(0n)
})

it('空台账汇总缺失时保留未知，不造零', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ data: { summary: {}, items: [] } })))
  const signal = new AbortController().signal
  expect((await loadBudgets('P', signal)).amount).toBeNull()
  expect((await loadCosts('P', signal)).amount).toBeNull()
})
