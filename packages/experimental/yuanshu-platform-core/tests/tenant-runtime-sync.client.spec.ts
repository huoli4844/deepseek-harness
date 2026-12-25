/** 客户端按本机登录信息通知宿主激活或释放租户插件。 */
import { afterEach, expect, it, vi } from 'vitest'
import { syncTenantRuntime } from '../src/client/tenant-runtime-sync.ts'

function storage(values: Record<string, string>) {
  const state = new Map(Object.entries(values))
  return {
    state,
    getItem: (key: string) => state.get(key) ?? null,
    setItem: (key: string, value: string) => { state.set(key, value) },
    removeItem: (key: string) => { state.delete(key) },
  }
}

afterEach(() => { vi.unstubAllGlobals() })

it('有租户与令牌时带上授权头请求激活', () => {
  const local = storage({ 'yuanshu-active-tenant': '12', 'workbench-client-token': 'token' })
  vi.stubGlobal('localStorage', local)
  const fetch = vi.fn(async () => new Response(null, { status: 204 }))
  syncTenantRuntime(fetch)
  expect(fetch).toHaveBeenCalledOnce()
  expect(fetch.mock.calls[0]).toEqual(['/yuanshu-tenant/activate', {
    method: 'POST',
    headers: { authorization: 'Bearer token', 'X-Active-Tenant': '12' },
  }])
})

it('没有登录信息或租户非法时请求释放', () => {
  const local = storage({ 'yuanshu-active-tenant': 'bad tenant' })
  vi.stubGlobal('localStorage', local)
  const fetch = vi.fn(async () => new Response(null, { status: 204 }))
  syncTenantRuntime(fetch)
  expect(fetch).toHaveBeenCalledWith('/yuanshu-tenant/deactivate', { method: 'POST' })
})

it('激活响应包含航宇插件时写入当前租户标记', async () => {
  const local = storage({ 'yuanshu-active-tenant': '12', 'workbench-client-token': 'token' })
  vi.stubGlobal('localStorage', local)
  const fetch = vi.fn(async () => Response.json({
    data: { tenant: '12', entries: ['dsh-yuanshu-hangyu', 'dsh-yuanshu-hangyu-tasks'] },
  }))
  syncTenantRuntime(fetch)
  await vi.waitFor(() => { expect(local.state.get('yuanshu-tenant-hangyu')).toBe('12') })
})
