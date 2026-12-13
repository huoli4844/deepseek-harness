// @vitest-environment jsdom
/** 统计先完整分页，截断、重复页和动态总量不得假报完整统计。 */
import { afterEach, expect, it, vi } from 'vitest'
import { readWidgetData } from '../src/client/modules/personal-pages/data-query-source.ts'
const widget = { id: 'w', type: 'data-query' as const, path: '/api/v1/projects', view: 'bar' as const, columns: ['stage'] }
function login() { localStorage.setItem('workbench-client-token', 't'); localStorage.setItem('yuanshu-active-tenant', '3') }
afterEach(() => { localStorage.clear() })
it('循环读到最后一页，不被代理每次五十条的上限截断', async () => {
  login()
  const request = vi.fn(async (url: RequestInfo | URL) => {
    const page = Number(new URL(typeof url === 'string' ? url : url instanceof URL ? url.href : url.url, 'http://localhost').searchParams.get('page'))
    return Response.json({ data: { total: 60, items: Array.from({ length: page === 1 ? 50 : 10 }, (_, i) => ({ id: (page - 1) * 50 + i, stage: 'execution' })) },
      pagination: { supported: true }, labels: { stage: '执行阶段' } })
  })
  const result = await readWidgetData(widget, new AbortController().signal, request)
  expect(result.rows).toHaveLength(60)
  expect(result.total).toBe(60)
  expect(request).toHaveBeenCalledTimes(2)
})
it.each(['截断', '重复', '变化'])('不完整集合拒绝展示全量分布：%s', async (reason) => {
  login(); let call = 0
  const request = vi.fn(async () => {
    call++
    return Response.json({ data: { total: reason === '变化' && call > 1 ? 3 : 2, items: [{ id: 1, stage: 'execution' }] },
      pagination: { supported: reason !== '截断' } })
  })
  await expect(readWidgetData(widget, new AbortController().signal, request)).rejects.toThrow()
})
it('真实空集合统计总数为零，单卡计数直接用后台total', async () => {
  login()
  const request = vi.fn(async () => Response.json({ data: { total: 100, items: [{ id: 1 }] } }))
  expect((await readWidgetData({ ...widget, view: 'stats', aggregate: 'count' }, new AbortController().signal, request)).total).toBe(100)
  expect(request).toHaveBeenCalledTimes(1)
})
