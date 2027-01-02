// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACCESS_TOKEN_REFRESHED_EVENT, installTokenRefreshFetch, refreshAccessToken, REFRESH_TOKEN_KEY, sameRefreshedAccess } from '../src/client/token-refresh.ts'
import { createCredentialGuard } from '../src/client/modules/business-forms/source.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

/**
 * 同一个 fetch stub 同时充当底层实现与全局 fetch：宿主方法装上包装后供重放测试调用，
 * 全局 fetch 供 refreshAccessToken 内部使用，调用记录合并在一起断言。
 */
function setup() {
  const fetchMock = vi.fn<typeof fetch>()
  const host: { fetch: typeof fetch } = { fetch: fetchMock }
  vi.stubGlobal('fetch', fetchMock)
  installTokenRefreshFetch(host)
  return { call: host.fetch, fetchMock }
}

function refreshResponse(): Response {
  return Response.json({ code: 200, message: 'success', data: { access_token: 'new-access', refresh_token: 'new-refresh' } })
}

function authFailure(): Response {
  return Response.json({ code: 401, message: 'Token has been revoked', error_code: 'AUTH_TOKEN_REVOKED' }, { status: 401 })
}

describe('云端令牌静默刷新', () => {
  it('个人网盘、公共网盘和项目文件夹读取遇到过期凭证时共用一次刷新，保留原查询和租户', async () => {
    localStorage.setItem('workbench-client-token', 'drive-old')
    localStorage.setItem('yuanshu-active-tenant', 'tenant-a')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'drive-refresh')
    const { call, fetchMock } = setup()
    const headers = new Headers({ authorization: 'Bearer drive-old', 'X-Active-Tenant': 'tenant-a' })
    const paths = ['/yuanshu-doclib/drive/entries?area=personal&parent=0', '/yuanshu-doclib/drive/entries?area=public&parent=0',
      '/yuanshu-doclib/collections', '/yuanshu-doclib/documents?collection_id=7&page=2']
    const retried: string[] = []
    fetchMock.mockImplementation(async (input, init) => {
      if (input === '/yuanshu-api/api/v1/refresh') return refreshResponse()
      const sent = new Headers(init?.headers)
      if (sent.get('authorization') === 'Bearer drive-old') {
        return Response.json({ code: 401, error_code: 'AUTH_TOKEN_EXPIRED' }, { status: 401 })
      }
      expect(sent.get('authorization')).toBe('Bearer new-access')
      expect(sent.get('X-Active-Tenant')).toBe('tenant-a')
      if (typeof input === 'string') retried.push(input)
      return Response.json({ code: 200 })
    })
    const results = await Promise.all(paths.map(path => call(path, { headers })))
    expect(results.map(response => response.status)).toEqual([200, 200, 200, 200])
    expect(retried.sort()).toEqual([...paths].sort())
    // 另一页的旧请求较晚收到 401，沿用已刷新的令牌。
    expect((await call('/yuanshu-doclib/documents?page=3', { headers })).status).toBe(200)
    expect(fetchMock.mock.calls.filter(([path]) => path === '/yuanshu-api/api/v1/refresh')).toHaveLength(1)
  })

  it.each(['workbench-client-token', 'yuanshu-active-tenant'])('资料库请求期间切换 %s 后不重放旧请求', async (key) => {
    localStorage.setItem('workbench-client-token', 'drive-before')
    localStorage.setItem('yuanshu-active-tenant', 'tenant-a')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'drive-refresh')
    const { call, fetchMock } = setup()
    fetchMock.mockImplementation(async () => {
      localStorage.setItem(key, 'other')
      return authFailure()
    })
    const headers = { authorization: 'Bearer drive-before', 'X-Active-Tenant': 'tenant-a' }
    const response = await call('/yuanshu-doclib/collections', { headers })
    expect(response.status).toBe(401)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('插件重载后仍能刷新，读取已取消时不重放', async () => {
    localStorage.setItem('workbench-client-token', 'drive-reload')
    localStorage.setItem('yuanshu-active-tenant', 'tenant-a')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'drive-refresh')
    const controller = new AbortController()
    const original = vi.fn<typeof fetch>(async (input) => {
      if (input !== '/yuanshu-api/api/v1/refresh') return authFailure()
      controller.abort()
      return refreshResponse()
    })
    vi.stubGlobal('fetch', original)
    const host: { fetch: typeof fetch } = { fetch: original }
    const uninstall = installTokenRefreshFetch(host)
    uninstall()
    const cleanup = installTokenRefreshFetch(host)
    try {
      const headers = { authorization: 'Bearer drive-reload', 'X-Active-Tenant': 'tenant-a' }
      const response = await host.fetch('/yuanshu-doclib/collections', { headers, signal: controller.signal })
      expect(response.status).toBe(401)
      expect(original).toHaveBeenCalledTimes(2)
      expect(controller.signal.aborted).toBe(true)
    } finally {
      cleanup()
    }
  })

  it('资料库写入、跨域请求、宿主拒绝和权限不足均不触发刷新', async () => {
    localStorage.setItem('workbench-client-token', 'drive-current')
    localStorage.setItem('yuanshu-active-tenant', 'tenant-a')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'drive-refresh')
    const { call, fetchMock } = setup()
    const headers = { authorization: 'Bearer drive-current', 'X-Active-Tenant': 'tenant-a' }
    fetchMock.mockResolvedValueOnce(authFailure()).mockResolvedValueOnce(authFailure())
      .mockResolvedValueOnce(new Response('unauthorized', { status: 401 }))
      .mockResolvedValueOnce(Response.json({ code: 403 }, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ code: 401, error_code: 'AUTH_HEADER_MISSING' }, { status: 401 }))
    await call('/yuanshu-doclib/drive/upload', { method: 'POST', headers })
    await call('https://example.invalid/yuanshu-doclib/collections', { headers })
    await call('/yuanshu-doclib/collections', { headers })
    await call('/yuanshu-doclib/drive/entries?area=public', { headers })
    await call('/yuanshu-doclib/collections', { headers })
    expect(fetchMock).toHaveBeenCalledTimes(5)
  })

  it('401 后轮换令牌并以新 Bearer 重放原请求', async () => {
    localStorage.setItem('workbench-client-token', 'old-access')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const { call, fetchMock } = setup()
    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url === '/yuanshu-api/api/v1/refresh') return refreshResponse()
      return new Headers(init?.headers).get('authorization') === 'Bearer new-access'
        ? Response.json({ data: { ok: true } }) : authFailure()
    })
    const response = await call('/yuanshu-workbench/customers', { headers: { authorization: 'Bearer old-access' } })
    expect(response.status).toBe(200)
    expect(fetchMock.mock.calls).toHaveLength(3)
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/yuanshu-api/api/v1/refresh')
    const refreshBody = fetchMock.mock.calls[1]?.[1]?.body
    expect(typeof refreshBody === 'string' ? refreshBody : '').toContain('old-refresh')
    expect(localStorage.getItem('workbench-client-token')).toBe('new-access')
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('new-refresh')
    expect(localStorage.getItem('yuanshu-token')).toBe('new-access')
    expect(sameRefreshedAccess('old-access', 'new-access')).toBe(true)
    expect(sameRefreshedAccess('another-account', 'new-access')).toBe(false)
  })

  it('附件上传遇到 401 时刷新令牌并重放同一份 FormData', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const { call, fetchMock } = setup()
    const form = new FormData()
    form.append('file', new File(['image'], 'screen.png', { type: 'image/png' }))
    fetchMock.mockImplementation(async (input, init) => {
      if (input === '/yuanshu-api/api/v1/refresh') return refreshResponse()
      return new Headers(init?.headers).get('authorization') === 'Bearer new-access'
        ? Response.json({ data: { file_id: 42 } }) : authFailure()
    })
    const response = await call('/yuanshu-workbench/feedback/upload', {
      method: 'POST', headers: { authorization: 'Bearer old-access' }, body: form,
    })
    expect(response.status).toBe(200)
    expect(fetchMock.mock.calls).toHaveLength(3)
    expect(fetchMock.mock.calls[2]?.[1]?.body).toBe(form)
    expect(new Headers(fetchMock.mock.calls[2]?.[1]?.headers).get('authorization')).toBe('Bearer new-access')
  })

  it('日报账号校验允许同一登录的令牌轮换，仍拒绝手动切换凭证', async () => {
    localStorage.setItem('workbench-client-token', 'before-refresh')
    localStorage.setItem('yuanshu-active-tenant', 'tenant-a')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-before')
    const guard = createCredentialGuard()
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ data: {
      access_token: 'after-refresh', refresh_token: 'refresh-after',
    } })))
    expect(await refreshAccessToken()).toBe(true)
    expect(guard()).toBe(true)
    localStorage.setItem('workbench-client-token', 'another-login')
    expect(guard()).toBe(false)
  })

  it('刷新被拒绝时清除刷新令牌并返回原始 401', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'expired-refresh')
    const { call, fetchMock } = setup()
    fetchMock.mockImplementation(async input => input === '/yuanshu-api/api/v1/refresh'
      ? Response.json({ message: 'invalid refresh token' }, { status: 401 }) : authFailure())
    const response = await call('/yuanshu-workbench/customers')
    expect(response.status).toBe(401)
    expect(fetchMock.mock.calls).toHaveLength(2)
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBeNull()
  })

  it('无刷新令牌时不发起刷新', async () => {
    const { call, fetchMock } = setup()
    fetchMock.mockResolvedValue(authFailure())
    await call('/yuanshu-workbench/customers')
    expect(fetchMock.mock.calls).toHaveLength(1)
  })

  it('宿主业务路由的会话 401 不触发令牌刷新', async () => {
    localStorage.setItem('workbench-client-token', 'old-access')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const { call, fetchMock } = setup()
    fetchMock.mockResolvedValue(Response.json({ data: null }, { status: 401 }))
    const response = await call('/yuanshu-workbench/daily-report-runtime/personal-page-draft')
    expect(response.status).toBe(401)
    expect(fetchMock.mock.calls).toHaveLength(1)
    expect(localStorage.getItem('workbench-client-token')).toBe('old-access')
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('old-refresh')
  })

  it('刷新接口自身的 401 不重放，避免循环', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const { call, fetchMock } = setup()
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))
    const response = await call('/yuanshu-api/api/v1/refresh', { method: 'POST', body: JSON.stringify({ refresh_token: 'old-refresh' }) })
    expect(response.status).toBe(401)
    expect(fetchMock.mock.calls).toHaveLength(1)
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('old-refresh')
  })

  it('非元枢业务面的 401 不触发刷新', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const { call, fetchMock } = setup()
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))
    await call('/api/session/list')
    expect(fetchMock.mock.calls).toHaveLength(1)
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('old-refresh')
  })

  it('并发 401 共享同一次刷新（单飞），随后各自重放', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const { call, fetchMock } = setup()
    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url === '/yuanshu-api/api/v1/refresh') return refreshResponse()
      return new Headers(init?.headers).get('authorization') === 'Bearer new-access'
        ? Response.json({ data: { ok: true } }) : authFailure()
    })
    const [first, second] = await Promise.all([
      call('/yuanshu-workbench/customers', { headers: { authorization: 'Bearer old-access' } }),
      call('/yuanshu-workbench/todos', { headers: { authorization: 'Bearer old-access' } }),
    ])
    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    const refreshCalls = fetchMock.mock.calls.filter(([input]) => input === '/yuanshu-api/api/v1/refresh')
    expect(refreshCalls).toHaveLength(1)
  })

  it('在途请求的旧令牌已被其他请求轮换时直接重放而不重复刷新', async () => {
    localStorage.setItem('workbench-client-token', 'old-access')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const { call, fetchMock } = setup()
    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url === '/yuanshu-api/api/v1/refresh') return refreshResponse()
      return new Headers(init?.headers).get('authorization') === 'Bearer new-access'
        ? Response.json({ data: { ok: true } }) : authFailure()
    })
    await call('/yuanshu-workbench/customers', { headers: { authorization: 'Bearer old-access' } })
    fetchMock.mockClear()
    const response = await call('/yuanshu-workbench/todos', { headers: { authorization: 'Bearer old-access' } })
    expect(response.status).toBe(200)
    expect(fetchMock.mock.calls.some(([input]) => input === '/yuanshu-api/api/v1/refresh')).toBe(false)
    expect(fetchMock.mock.calls).toHaveLength(2)
  })

  it('刷新成功后广播凭证变更事件', async () => {
    localStorage.setItem('workbench-client-token', 'old-access')
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const listener = vi.fn()
    window.addEventListener(ACCESS_TOKEN_REFRESHED_EVENT, listener)
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => refreshResponse()))
    await expect(refreshAccessToken()).resolves.toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
    window.removeEventListener(ACCESS_TOKEN_REFRESHED_EVENT, listener)
  })

  it('refreshAccessToken 对缺字段的响应返回 false 且不写回令牌', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh')
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ code: 200, data: { access_token: 'only-access' } }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(refreshAccessToken()).resolves.toBe(false)
    expect(localStorage.getItem('workbench-client-token')).toBeNull()
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('old-refresh')
  })
})
