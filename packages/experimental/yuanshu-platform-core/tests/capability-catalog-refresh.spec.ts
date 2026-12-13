/** 本地目录联调验证：条件刷新、缓存新鲜度、删接口、失败不采用过期快照。 */
import { afterEach, expect, it, vi } from 'vitest'
import { CapabilityCatalogStore } from '../src/capability-catalog/store.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
const stores: CapabilityCatalogStore[] = []
afterEach(() => { stores.splice(0).forEach((store) =>{  store.close() }); vi.unstubAllGlobals(); vi.useRealTimers() })
function store() { const value = new CapabilityCatalogStore(':memory:'); stores.push(value); return value }
const doc = { paths: { '/api/v1/projects': { get: { operationId: 'listProjects', summary: '查询项目', parameters: [{ in: 'query', name: 'name', schema: { type: 'string' } }],
  responses: { '200': { content: { 'application/json': { schema: { type: 'object' } } } } } } } } }
it('新宿主复用五分钟内本地快照，手动刷新使用 ETag，304 不重写能力行', async () => {
  const db = store()
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(doc, { headers: { etag: 'current' } }))
    .mockResolvedValueOnce(new Response(null, { status: 304 }))
  vi.stubGlobal('fetch', request)
  const first = createSwaggerLookup('https://service.test', new AbortController().signal, false, db)
  await first.refresh()
  const replace = vi.spyOn(db, 'replace')
  const next = createSwaggerLookup('https://service.test', new AbortController().signal, false, db)
  expect((await next.reads())?.[0]?.path).toBe('/api/v1/projects')
  expect(request).toHaveBeenCalledTimes(1)
  expect((await next.searchReads('项目', {}))?.[0]?.path).toBe('/api/v1/projects')
  await next.refresh()
  expect(request.mock.calls[1]?.[1]?.headers).toEqual({ 'If-None-Match': 'current' })
  expect(replace).not.toHaveBeenCalled()
  const result = await next.search('项目 GET')
  expect(result).toMatchObject({ total: 1, operations: [{ operationId: 'listProjects' }] })
  expect(result.operations?.[0]).not.toHaveProperty('params')
})
it('云端删除接口后本地同步清除，刷新失败不执行过期目录', async () => {
  vi.useFakeTimers()
  const db = store()
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(doc))
    .mockResolvedValueOnce(Response.json({ paths: {} })).mockResolvedValueOnce(new Response(null, { status: 503 }))
  vi.stubGlobal('fetch', request)
  const lookup = createSwaggerLookup('https://service.test', new AbortController().signal, false, db)
  await lookup.refresh()
  await lookup.refresh()
  expect(await lookup.search('项目')).toMatchObject({ total: 0 })
  expect(db.entries('rest:https://service.test', '')).toEqual([])
  vi.advanceTimersByTime(300_001)
  expect(await lookup.reads()).toBeUndefined()
  expect(request).toHaveBeenCalledTimes(3)
})
it('请求合并且坏响应不能覆盖已验证目录', async () => {
  const db = store()
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(doc)).mockResolvedValueOnce(Response.json({ error: 'bad' }))
  vi.stubGlobal('fetch', request)
  const lookup = createSwaggerLookup('https://service.test', new AbortController().signal, false, db)
  await Promise.all([lookup.refresh(), lookup.reads()])
  expect(request).toHaveBeenCalledTimes(1)
  expect(await lookup.refresh()).toBeUndefined()
  expect(db.entries('rest:https://service.test', '项目')).toHaveLength(1)
})
