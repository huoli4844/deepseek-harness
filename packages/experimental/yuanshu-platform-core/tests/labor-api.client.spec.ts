// @vitest-environment jsdom
/** 工时接口客户端回归：数值工时请求体与精简响应解析。 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { deleteLabor, saveLabor } from '../src/client/modules/business-modules/project-registration-api.ts'

const draft = { work_date: '2026-12-21', hours: '6.5', work_type: 'direct', description: '核对工时接口' }

beforeEach(() => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
})

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('新增工时发送数字小时数并解析精简返回', async () => {
  const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
    expect(init?.method).toBe('POST')
    expect(typeof init?.body).toBe('string')
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    expect(body).toMatchObject({ hours: 6.5, work_date: '2026-12-21' })
    return Response.json({ code: 200, data: { id: 32, code: 'FLH-2026-000004' } })
  })
  vi.stubGlobal('fetch', fetcher)
  await expect(saveLabor('P1', undefined, draft, new AbortController().signal))
    .resolves.toEqual({ id: 32, code: 'FLH-2026-000004' })
  expect(fetcher).toHaveBeenCalledWith('/yuanshu-workbench/projects/P1/labor-hours', expect.any(Object))
})

it('编辑工时解析状态返回并允许带记录标识更新', async () => {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    expect(url).toBe('/yuanshu-workbench/projects/P1/labor-hours/32')
    expect(init?.method).toBe('PUT')
    return Response.json({ code: 200, data: { id: 32, status: 'draft' } })
  })
  vi.stubGlobal('fetch', fetcher)
  await expect(saveLabor('P1', 32, { ...draft, hours: '2' }, new AbortController().signal))
    .resolves.toEqual({ id: 32, status: 'draft' })
})

it('删除工时返回后台确认的记录标识', async () => {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    expect(url).toBe('/yuanshu-workbench/projects/P1/labor-hours/32')
    expect(init?.method).toBe('DELETE')
    return Response.json({ code: 200, data: { id: 32 } })
  })
  vi.stubGlobal('fetch', fetcher)
  await expect(deleteLabor('P1', 32, new AbortController().signal)).resolves.toBe(32)
})
