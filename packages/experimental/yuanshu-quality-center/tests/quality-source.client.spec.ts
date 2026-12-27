// @vitest-environment jsdom
/** 质量数据读取覆盖多页全集、权限拒绝、截断、总数变化、身份切换及取消，不连接真实业务服务。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createQualitySource } from '../src/client/modules/quality-center/source.ts'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { completeBusinessRows } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
it('逐页完整读取后统计，单来源拒绝不影响其他集合', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const read = vi.fn(async (resource: string, params: Readonly<Record<string, string>>) => {
    if (resource === 'ncm-orders') throw new BusinessReadError(403)
    if (resource !== 'inspections') return { items: [], total: 0 }
    const page = Number(params.page)
    return { items: Array.from({ length: page === 1 ? 50 : 3 }, (_, i) => ({ id: (page - 1) * 50 + i + 1 })), total: 53 }
  })
  const result = await createQualitySource(read)(new AbortController().signal)
  expect(result.inspections.state).toBe('ready')
  if (result.inspections.state === 'ready') expect(result.inspections.rows).toHaveLength(53)
  expect(result['ncm-orders'].state).toBe('denied')
  expect(result.arrivals.state).toBe('ready')
  expect(read.mock.calls.filter(([resource]) => resource === 'inspections')).toHaveLength(2)
})
it('重复页、总数变化、缺少总数和超额返回都不能当作全量统计', async () => {
  const signal = new AbortController().signal
  for (const read of [
    async () => ({ items: [{ id: 1 }], total: 2 }),
    async (_resource: string, params: Readonly<Record<string, string>>) => ({ items: [{ id: params.page }], total: params.page === '1' ? 2 : 3 }),
    async () => ({ items: [{ id: 1 }] }),
    async () => ({ items: [{ id: 1 }], total: 0 }),
  ]) await expect(completeBusinessRows('inspections', signal, read)).rejects.toThrow()
})
it('读取期间切换租户时丢弃结果，并保持只读请求', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  localStorage.setItem('yuanshu-active-tenant', 'tenant-a')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => {
    expect(init?.method).toBeUndefined()
    localStorage.setItem('yuanshu-active-tenant', 'tenant-b')
    return Response.json({ data: { items: [{ id: 1 }], total: 1 } })
  })
  vi.stubGlobal('fetch', fetcher)
  const result = await createQualitySource()(new AbortController().signal)
  expect(result.inspections.state).toBe('failure')
  expect(result['quality-exceptions'].state).toBe('failure')
})
it('取消请求拒绝发布快照', async () => {
  const controller = new AbortController()
  controller.abort()
  const read = vi.fn(async () => ({ items: [], total: 0 }))
  await expect(createQualitySource(read)(controller.signal)).rejects.toThrow()
  expect(read).not.toHaveBeenCalled()
})
