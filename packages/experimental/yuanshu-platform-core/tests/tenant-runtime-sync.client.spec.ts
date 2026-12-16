/** 客户端按本机登录信息通知宿主激活或释放租户插件。 */
import { afterEach, expect, it, vi } from 'vitest'
import { syncTenantRuntime } from '../src/client/tenant-runtime-sync.ts'

function storage(values: Record<string, string>) {
  return { getItem: (key: string) => values[key] ?? null }
}

afterEach(() => { vi.unstubAllGlobals() })

it('有租户与令牌时带上授权头请求激活', () => {
  vi.stubGlobal('localStorage', storage({ 'yuanshu-active-tenant': '12', 'workbench-client-token': 'token' }))
  const fetch = vi.fn(async () => new Response(null, { status: 204 }))
  syncTenantRuntime(fetch)
  expect(fetch).toHaveBeenCalledOnce()
  expect(fetch.mock.calls[0]).toEqual(['/yuanshu-tenant/activate', {
    method: 'POST',
    headers: { authorization: 'Bearer token', 'X-Active-Tenant': '12' },
  }])
})

it('没有登录信息或租户非法时请求释放', () => {
  vi.stubGlobal('localStorage', storage({ 'yuanshu-active-tenant': 'bad tenant' }))
  const fetch = vi.fn(async () => new Response(null, { status: 204 }))
  syncTenantRuntime(fetch)
  expect(fetch).toHaveBeenCalledWith('/yuanshu-tenant/deactivate', { method: 'POST' })
})
