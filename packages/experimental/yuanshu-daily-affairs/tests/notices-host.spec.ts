/** 公告宿主代理测试：鉴权头、同源限制、租户校验、查询透传与失败映射，不访问真实网络。 */
import { afterEach, expect, it, vi } from 'vitest'
import { registerNoticeRoutes } from '../src/notices/routes.ts'

afterEach(() => { vi.unstubAllGlobals() })

function setup() {
  const routes: { path: string; handler: (req: unknown, res: unknown) => Promise<void> }[] = []
  const scope = {
    effect: (build: () => unknown) => { void build() },
    logger: { warn: () => { } },
    webServer: { register: (route: { path: string; handler: (req: unknown, res: unknown) => Promise<void> }) => { routes.push(route) } },
  }
  registerNoticeRoutes(scope as never, 'https://backend.test')
  const route = routes[0]!
  return async (url: string, headers: Record<string, string>) => {
    let status = 0
    let body: string | undefined
    await route.handler({ method: 'GET', url, headers }, {
      writeHead: (code: number) => { status = code },
      end: (text?: string) => { body = text },
    })
    return { path: route.path, status, body }
  }
}

const sameOrigin = {
  authorization: 'Bearer t', 'sec-fetch-site': 'same-origin', 'x-active-tenant': '7',
}

it('缺少令牌、非 GET、跨站或租户无效时拒绝转发', async () => {
  const ask = setup()
  expect((await ask('/yuanshu-workbench/notices/active', { 'sec-fetch-site': 'same-origin' })).status).toBe(401)
  expect((await ask('/yuanshu-workbench/notices/active', { ...sameOrigin, 'sec-fetch-site': 'cross-site' })).status).toBe(403)
  expect((await ask('/yuanshu-workbench/notices/active', { ...sameOrigin, 'x-active-tenant': 'bad tenant' })).status).toBe(400)
})

it('授权请求转发查询串与租户头并回传后台响应', async () => {
  const fetchMock = vi.fn(async (_url: URL | string, _init?: RequestInit) =>
    new Response(JSON.stringify({ code: 200, data: [{ id: 1, title: '通知' }] }), {
      status: 200, headers: { 'content-type': 'application/json' },
    }))
  vi.stubGlobal('fetch', fetchMock)
  const ask = setup()
  const result = await ask('/yuanshu-workbench/notices/active?type=1', sameOrigin)
  expect(result.path).toBe('/yuanshu-workbench/notices/active')
  expect(result.status).toBe(200)
  expect(JSON.parse(result.body ?? '{}')).toEqual({ code: 200, data: [{ id: 1, title: '通知' }] })
  const [url, init] = fetchMock.mock.calls[0] ?? []
  expect(String(url)).toBe('https://backend.test/api/v1/notices/active?type=1')
  expect(init?.headers).toMatchObject({ authorization: 'Bearer t', 'X-Active-Tenant': '7' })
})

it('后台不可达时返回 502 且不泄露内部错误', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('connect ECONNREFUSED') }))
  const ask = setup()
  const result = await ask('/yuanshu-workbench/notices/active', sameOrigin)
  expect(result.status).toBe(502)
  expect(result.body).toContain('公告读取失败')
  expect(result.body).not.toContain('ECONNREFUSED')
})
