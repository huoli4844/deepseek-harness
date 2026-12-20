import type { IncomingMessage, ServerResponse } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { afterEach, expect, it, vi } from 'vitest'
import { apply, Config, inject } from '../src/index.ts'

let context: Context | undefined

afterEach(async () => {
  const active = context
  context = undefined
  await active?.fiber.dispose()
  vi.unstubAllGlobals()
})

function setup(rejection: 401 | 403 | undefined, options: {
  loginDist?: string
  locale?: string
  update?: ReturnType<typeof vi.fn>
} = {}): {
  route: WebRoute
  loginRoute: WebRoute
  localeRoute: WebRoute
  response: ServerResponse
  disposers: Array<ReturnType<typeof vi.fn>>
  responseState: {
    status: number | undefined
    headers: Record<string, string> | undefined
    body: string | undefined
  }
  entryUrl: ReturnType<typeof vi.fn>
  settingsUpdate: ReturnType<typeof vi.fn>
} {
  const routes: WebRoute[] = []
  const disposers: Array<ReturnType<typeof vi.fn>> = []
  const active = new Context()
  context = active
  active.provide('webServer', {
    register(route: WebRoute) {
      routes.push(route)
      const dispose = vi.fn()
      disposers.push(dispose)
      return dispose
    },
  } as never)
  const entryUrl = vi.fn((url: string) => `${url}?token=launch-token`)
  active.on('webserver/entry-url', (baseUrl, entries) => {
    entries.push({ label: 'dsh web', url: entryUrl(baseUrl), open: true })
  })
  const connection = {
    admit: vi.fn(() => rejection === undefined ? { peer: {} } : { rejection }),
  }
  active.provide('connection', connection as never)
  active.provide('webApp', { getAdvertisedUrl: () => 'https://example.test/workbench/' } as never)
  const settingsUpdate = options.update ?? vi.fn(async () => {})
  active.provide('settings', {
    describe: () => options.locale === undefined ? [] : [{ ns: 'locale', value: { preference: options.locale } }],
    update: settingsUpdate,
  } as never)
  apply(active, new Config({
    yuanshuApiUrl: 'https://yuanshu.test',
    ...(options.loginDist === undefined ? {} : { loginDist: options.loginDist }),
  }))

  const route = routes.find(candidate => candidate.path === '/yuanshu-token')
  if (route === undefined) throw new Error('yuanshu-login-server: authentication handoff route is missing')
  const loginRoute = routes.find(candidate => candidate.path === '/login')
  if (loginRoute === undefined) throw new Error('yuanshu-login-server: login route is missing')
  const localeRoute = routes.find(candidate => candidate.path === '/login-locale')
  if (localeRoute === undefined) throw new Error('yuanshu-login-server: login locale route is missing')
  const responseState = {
    status: undefined as number | undefined,
    headers: undefined as Record<string, string> | undefined,
    body: undefined as string | undefined,
  }
  const response = {
    writeHead(status: number, headers?: Record<string, string>) {
      responseState.status = status
      responseState.headers = headers
      return this
    },
    end(body?: string) {
      responseState.body = body
      return this
    },
  } as never as ServerResponse
  return { route, loginRoute, localeRoute, response, responseState, disposers, entryUrl, settingsUpdate }
}

function request(headers: Record<string, string>, remoteAddress?: string, url = '/'): IncomingMessage {
  return { url, headers, socket: { remoteAddress } } as IncomingMessage
}

function localeRequest(body: unknown, method = 'POST'): IncomingMessage {
  const bytes = Buffer.from(JSON.stringify(body))
  return {
    method,
    url: '/login-locale',
    headers: { host: 'example.test', 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
    async *iterator() { yield bytes },
  } as never as IncomingMessage
}

it.each(['127.0.0.1', '::1', '192.0.2.8', undefined])('旧离线请求头不能绕过认证：%s', async (address) => {
  const { route, response, responseState, entryUrl } = setup(401)
  await route.handler(request({ host: 'localhost', 'x-yuanshu-offline-login': '1' }, address), response)
  expect(responseState.status).toBe(401)
  expect(entryUrl).not.toHaveBeenCalled()
})

it('旧离线请求头不能绕过Host和Origin围栏', async () => {
  const { route, response, responseState } = setup(403)
  await route.handler(request({ host: 'evil.test', 'x-yuanshu-offline-login': '1' }, '127.0.0.1'), response)
  expect(responseState.status).toBe(403)
})

it('declares the nested authentication service used by Connection admission', () => {
  expect(inject).toContain('connection.authentication')
})

it('publishes the external identity marker so the account launcher yields its slot', async () => {
  setup(undefined)
  const table: Array<{ kind: string; name: string; value: unknown }> = []
  context!.emit('webserver/index-inject', table as never, undefined as never)
  expect(table).toContainEqual({
    kind: 'global',
    name: '__DSH_EXTERNAL_IDENTITY__',
    value: { accountLauncher: true },
  })
})

it('rejects a request with neither a Harness session nor a YuanShu token', async () => {
  const { route, response, responseState, entryUrl } = setup(401)
  await route.handler(request({ host: 'example.test' }), response)

  expect(responseState.status).toBe(401)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(responseState.body).toBeUndefined()
  expect(entryUrl).not.toHaveBeenCalled()
})

it('rejects a YuanShu token the backend does not accept', async () => {
  const { route, response, responseState, entryUrl } = setup(401)
  const fetchMock = vi.fn(async () => new Response(null, { status: 401 }))
  vi.stubGlobal('fetch', fetchMock)
  await route.handler(request({ host: 'example.test', authorization: 'Bearer expired' }), response)

  expect(fetchMock).toHaveBeenCalledWith('https://yuanshu.test/api/v1/user/tenants', expect.objectContaining({
    headers: { authorization: 'Bearer expired' },
  }))
  expect(responseState.status).toBe(401)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(entryUrl).not.toHaveBeenCalled()
})

it('returns the authenticated URL once the YuanShu backend accepts the token', async () => {
  const { route, response, responseState, entryUrl } = setup(401)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })))
  await route.handler(request({ host: 'example.test', authorization: 'Bearer valid' }), response)

  expect(responseState.status).toBe(200)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(responseState.headers?.['content-type']).toBe('application/json; charset=utf-8')
  expect(entryUrl).toHaveBeenCalledWith('https://example.test/workbench/')
  expect(JSON.parse(responseState.body as string)).toEqual({
    url: 'https://example.test/workbench/?token=launch-token',
  })
})

it('rejects the handoff when the YuanShu backend is unreachable', async () => {
  const { route, response, responseState, entryUrl } = setup(401)
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('connect ECONNREFUSED') }))
  await route.handler(request({ host: 'example.test', authorization: 'Bearer valid' }), response)

  expect(responseState.status).toBe(401)
  expect(entryUrl).not.toHaveBeenCalled()
})

it('does not fall back to a token when the host fence rejects the request', async () => {
  const { route, response, responseState } = setup(403)
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  await route.handler(request({ host: 'evil.test', authorization: 'Bearer valid' }), response)

  expect(responseState.status).toBe(403)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(fetchMock).not.toHaveBeenCalled()
})

it('returns an authenticated URL for the advertised app root to an authenticated session', async () => {
  const { route, response, responseState, entryUrl } = setup(undefined)
  await route.handler(request({ host: 'example.test' }), response)

  expect(responseState.status).toBe(200)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(responseState.headers?.['content-type']).toBe('application/json; charset=utf-8')
  expect(entryUrl).toHaveBeenCalledWith('https://example.test/workbench/')
  expect(JSON.parse(responseState.body as string)).toEqual({
    url: 'https://example.test/workbench/?token=launch-token',
  })
})

it('releases all web-server routes when the plugin context is disposed', async () => {
  const { disposers } = setup(undefined)
  const active = context
  context = undefined
  await active?.fiber.dispose()

  expect(disposers).toHaveLength(6)
  for (const dispose of disposers) expect(dispose).toHaveBeenCalledOnce()
})

it('登录页切换语言写入 Host locale 设置并返回结果', async () => {
  const { localeRoute, response, responseState, settingsUpdate } = setup(undefined)
  await localeRoute.handler(localeRequest({ preference: 'en' }), response)

  expect(settingsUpdate).toHaveBeenCalledWith('locale', { preference: 'en' })
  expect(responseState.status).toBe(200)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(JSON.parse(responseState.body as string)).toEqual({ ok: true, preference: 'en' })
})

it('登录页语言接口拒绝非法语言、非 POST 和设置服务失败', async () => {
  const { localeRoute, response, responseState, settingsUpdate } = setup(undefined)
  await localeRoute.handler(localeRequest({ preference: 'ja' }), response)
  expect(responseState.status).toBe(400)
  expect(settingsUpdate).not.toHaveBeenCalled()

  await localeRoute.handler(localeRequest({ preference: 'zh' }, 'GET'), response)
  expect(responseState.status).toBe(405)

  const failing = setup(undefined, { update: vi.fn(async () => { throw new Error('unavailable') }) })
  await failing.localeRoute.handler(localeRequest({ preference: 'zh' }), failing.response)
  expect(failing.responseState.status).toBe(503)
})

it('登录页 HTML 注入 Host 设置的语言偏好供认证前读取', async () => {
  const distRoot = mkdtempSync(join(tmpdir(), 'yuanshu-login-dist-'))
  try {
    writeFileSync(join(distRoot, 'index.html'),
      '<!doctype html><html><body><script type="module" src="/login-assets/index.js"></script></body></html>')
    const { loginRoute, response, responseState } = setup(undefined, { loginDist: distRoot, locale: 'en' })
    await loginRoute.handler(request({ host: 'example.test' }, undefined, '/login'), response)

    expect(responseState.status).toBe(200)
    expect(responseState.headers?.['cache-control']).toBe('no-store')
    expect(responseState.body).toContain('window.__YUANSHU_LOCALE_PREFERENCE__ = "en";')
    expect(responseState.body).toContain('<script type="module" src="/login-assets/index.js"></script>')
  } finally {
    rmSync(distRoot, { recursive: true, force: true })
  }
})

it('未设置语言偏好时注入 null，由登录页回退浏览器语言', async () => {
  const distRoot = mkdtempSync(join(tmpdir(), 'yuanshu-login-dist-'))
  try {
    writeFileSync(join(distRoot, 'index.html'),
      '<!doctype html><html><body><script type="module" src="/login-assets/index.js"></script></body></html>')
    const { loginRoute, response, responseState } = setup(undefined, { loginDist: distRoot })
    await loginRoute.handler(request({ host: 'example.test' }, undefined, '/login'), response)

    expect(responseState.status).toBe(200)
    expect(responseState.body).toContain('window.__YUANSHU_LOCALE_PREFERENCE__ = null;')
  } finally {
    rmSync(distRoot, { recursive: true, force: true })
  }
})
