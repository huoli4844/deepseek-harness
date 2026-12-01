// @vitest-environment jsdom
/** 顶栏简报数据层只接受宿主返回的有效指标。 */
import { afterEach, expect, it, vi } from 'vitest'
import { readBriefingMetrics, readCeoFinance } from '../src/client/modules/header-metrics/source.ts'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('读取已授权岗位简报并丢弃无效指标', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kpis: [
    { label: '待办事项', value: 3 }, { label: '异常', value: '4' },
  ] }) })
  vi.stubGlobal('fetch', fetchMock)
  await expect(readBriefingMetrics(new AbortController().signal)).resolves.toEqual({
    kpis: [{ label: '待办事项', value: 3 }],
  })
  expect(fetchMock).toHaveBeenCalledWith('/yuanshu-workbench/header-metrics', expect.any(Object))
})

it('财务快照独立读取，保留后台返回的有效金额', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ finance: {
    projectCount: 2, activeProjects: 1, completedProjects: 1,
    budgetTotal: 150_000, contractAmount: 120_000, actualCost: 50_000,
  } }) })
  vi.stubGlobal('fetch', fetchMock)
  await expect(readCeoFinance(new AbortController().signal)).resolves.toEqual({
    projectCount: 2, activeProjects: 1, completedProjects: 1,
    budgetTotal: 150_000, contractAmount: 120_000, actualCost: 50_000,
  })
  expect(fetchMock).toHaveBeenCalledWith('/yuanshu-workbench/header-metrics?section=finance', expect.any(Object))
})

it('未登录时不发请求且不产生假数据', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  await expect(readBriefingMetrics(new AbortController().signal)).resolves.toBeUndefined()
  expect(fetchMock).not.toHaveBeenCalled()
})
