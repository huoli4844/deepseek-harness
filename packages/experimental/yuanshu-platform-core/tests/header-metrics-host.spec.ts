/** 岗位简报代理只采用后台正式响应中的有效指标。 */
import { afterEach, expect, it, vi } from 'vitest'
import { loadAllBriefingMetrics, loadBriefingMetrics } from '../src/header-metrics.ts'

afterEach(() => { vi.unstubAllGlobals() })

it('读取当前员工岗位简报并验证整数指标契约', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({
    code: 200, data: { kpis: [
      { label: '待处理事项', value: 7 }, { label: '无效项', value: '8' },
    ] },
  }) })
  vi.stubGlobal('fetch', fetchMock)
  await expect(loadBriefingMetrics('https://example.test', { authorization: 'Bearer test' },
    new AbortController().signal)).resolves.toEqual([{ label: '待处理事项', value: 7 }])
  expect(fetchMock).toHaveBeenCalledWith('https://example.test/api/v1/apps/shaoshi/workbench/briefing',
    expect.objectContaining({ redirect: 'error' }))
})

it('后台业务失败时不返回零值或演示指标', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ code: 403, data: { kpis: [] } }) }))
  await expect(loadBriefingMetrics('https://example.test', {}, new AbortController().signal))
    .resolves.toBeUndefined()
})

it('汇总账号可访问的全部岗位指标并保留岗位来源', async () => {
  const fetchMock = vi.fn((url: string) => Promise.resolve({ ok: true, json: async () => url.endsWith('/positions')
    ? { code: 200, data: { current: 'a', options: [
      { code: 'a', title: '采购' }, { code: 'b', title: '人资' },
    ] } }
    : { code: 200, data: { kpis: [{ label: '待办', value: url.includes('position=a') ? 3 : 5 }] } },
  }))
  vi.stubGlobal('fetch', fetchMock)
  await expect(loadAllBriefingMetrics('https://example.test', {}, new AbortController().signal))
    .resolves.toEqual([
      { position: '采购', label: '待办', value: 3 },
      { position: '人资', label: '待办', value: 5 },
    ])
})

it('任一岗位简报失败时不把部分数据标为全部指标', async () => {
  const fetchMock = vi.fn((url: string) => Promise.resolve(url.endsWith('/positions')
    ? { ok: true, json: async () => ({ code: 200, data: { current: 'a', options: [
      { code: 'a', title: '采购' }, { code: 'b', title: '人资' },
    ] } }) }
    : { ok: !url.includes('position=b'), json: async () => ({ code: 200, data: { kpis: [] } }) }))
  vi.stubGlobal('fetch', fetchMock)
  await expect(loadAllBriefingMetrics('https://example.test', {}, new AbortController().signal))
    .resolves.toBeUndefined()
})
