/** 客户端日志上报路由：同源校验、结构校验与写入句柄调用。 */
import { expect, it, vi } from 'vitest'
import { registerClientLogRoute, registerLogFileRoutes, registerLogInfoRoute } from '../src/client-log-route.ts'
import { LocalLogFileTooLargeError, type LocalLogHandle } from '../src/local-log-file.ts'

type Route = {
  path: string
  handler: (req: unknown, res: unknown) => Promise<void>
}

function mockHandle(overrides: Partial<LocalLogHandle> = {}): LocalLogHandle {
  return {
    directory: '/tmp/yuanshu-logs',
    path: 'host.jsonl',
    appendClientLog: vi.fn(),
    listFiles: vi.fn(async () => []),
    readFile: vi.fn(async () => undefined),
    ...overrides,
  }
}

function setup() {
  const routes = new Map<string, Route>()
  const appendClientLog = vi.fn()
  const handle = mockHandle({ appendClientLog })
  const scope = {
    effect: (register: () => unknown) => { register() },
    webServer: { register: (route: Route) => { routes.set(route.path, route) } },
  }
  registerClientLogRoute(scope as never, handle)
  const route = routes.get('/yuanshu-workbench/logs/client')
  if (!route) throw new Error('缺少客户端日志路由')
  return { route, handle, appendClientLog }
}

function request(body: unknown, headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' }) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  const req = {
    method: 'POST',
    headers,
    iterator: async function* () { yield Buffer.from(text) },
  }
  let status = 0
  const res = { writeHead: (code: number) => { status = code; return res }, end: () => res }
  return { req, res, status: () => status }
}

it('接受同源页面的批量日志并交给宿主写入句柄', async () => {
  const { route, appendClientLog } = setup()
  const { req, res, status } = request({ records: [{
    ts: '2026-12-23T14:00:00.000Z',
    level: 'warn',
    name: 'client-plugin',
    message: '页面提示',
  }] })
  await route.handler(req, res)
  expect(status()).toBe(204)
  expect(appendClientLog).toHaveBeenCalledWith([{
    ts: '2026-12-23T14:00:00.000Z',
    level: 'warn',
    name: 'client-plugin',
    message: '页面提示',
  }])
})

it('拒绝非同源或格式错误的日志请求', async () => {
  const { route, appendClientLog } = setup()
  const forbidden = request({ records: [] }, { 'sec-fetch-site': 'cross-site' })
  await route.handler(forbidden.req, forbidden.res)
  expect(forbidden.status()).toBe(403)

  const invalid = request({ records: [{ ts: 'not-a-date', level: 'warn', name: 'x', message: 'y' }] })
  await route.handler(invalid.req, invalid.res)
  expect(invalid.status()).toBe(400)

  const broken = request('{')
  await route.handler(broken.req, broken.res)
  expect(broken.status()).toBe(400)

  expect(appendClientLog).not.toHaveBeenCalled()
})

it('提供同源日志目录查询路由', async () => {
  const routes = new Map<string, Route>()
  const scope = {
    effect: (register: () => unknown) => { register() },
    webServer: { register: (route: Route) => { routes.set(route.path, route) } },
  }
  registerLogInfoRoute(scope as never, mockHandle())
  const route = routes.get('/yuanshu-workbench/logs/info')
  if (!route) throw new Error('缺少日志目录路由')
  let status = 0
  let payload = ''
  const res = {
    writeHead: (code: number) => { status = code; return res },
    end: (body?: string) => { payload = body ?? ''; return res },
  }
  await route.handler({ method: 'GET', headers: { 'sec-fetch-site': 'same-origin' } }, res)
  expect(status).toBe(200)
  expect(JSON.parse(payload)).toEqual({ directory: '/tmp/yuanshu-logs' })

  const forbidden = { writeHead: (code: number) => { status = code; return forbidden }, end: () => forbidden }
  await route.handler({ method: 'GET', headers: { 'sec-fetch-site': 'cross-site' } }, forbidden)
  expect(status).toBe(403)
})

it('提供设置页日志列表和内容读取路由，并拒绝非法文件名与过大文件', async () => {
  const routes = new Map<string, Route>()
  const handle = mockHandle({
    listFiles: vi.fn(async () => [{ name: 'host-2026-12-27.jsonl', size: 12, updatedAt: '2026-12-27T00:00:00.000Z' }]),
    readFile: vi.fn(async (name: string) => name === 'host-2026-12-27.jsonl'
      ? { name, size: 12, updatedAt: '2026-12-27T00:00:00.000Z', content: '{"message":"ok"}\n' }
      : undefined),
  })
  const scope = {
    effect: (register: () => unknown) => { register() },
    webServer: { register: (route: Route) => { routes.set(route.path, route) } },
    logger: { warn: vi.fn() },
  }
  registerLogFileRoutes(scope as never, handle)
  const list = routes.get('/yuanshu-workbench/logs/files')
  const file = routes.get('/yuanshu-workbench/logs/file')
  if (!list || !file) throw new Error('缺少日志文件路由')
  const response = () => {
    let status = 0
    let payload = ''
    const res = {
      writeHead: (code: number) => { status = code; return res },
      end: (body?: string) => { payload = body ?? ''; return res },
    }
    return { res, status: () => status, payload: () => payload }
  }
  const listRes = response()
  await list.handler({ method: 'GET', headers: { 'sec-fetch-site': 'same-origin' }, url: '/yuanshu-workbench/logs/files' }, listRes.res)
  expect(listRes.status()).toBe(200)
  expect(JSON.parse(listRes.payload())).toEqual({
    directory: '/tmp/yuanshu-logs',
    files: [{ name: 'host-2026-12-27.jsonl', size: 12, updatedAt: '2026-12-27T00:00:00.000Z' }],
  })

  const contentRes = response()
  await file.handler({
    method: 'GET', headers: { 'sec-fetch-site': 'same-origin' },
    url: '/yuanshu-workbench/logs/file?name=host-2026-12-27.jsonl',
  }, contentRes.res)
  expect(contentRes.status()).toBe(200)
  expect(JSON.parse(contentRes.payload())).toMatchObject({ name: 'host-2026-12-27.jsonl', content: '{"message":"ok"}\n' })

  const missingRes = response()
  await file.handler({ method: 'GET', headers: { 'sec-fetch-site': 'same-origin' }, url: '/yuanshu-workbench/logs/file?name=../secret' }, missingRes.res)
  expect(missingRes.status()).toBe(404)

  const forbiddenRes = response()
  await file.handler({ method: 'GET', headers: { 'sec-fetch-site': 'cross-site' }, url: '/yuanshu-workbench/logs/file?name=x' }, forbiddenRes.res)
  expect(forbiddenRes.status()).toBe(403)

  const tooLarge = mockHandle({ readFile: vi.fn(async () => { throw new LocalLogFileTooLargeError(20 * 1024 * 1024) }) })
  const second = new Map<string, Route>()
  registerLogFileRoutes({
    effect: (register: () => unknown) => { register() },
    webServer: { register: (route: Route) => { second.set(route.path, route) } },
    logger: { warn: vi.fn() },
  } as never, tooLarge)
  const tooLargeRoute = second.get('/yuanshu-workbench/logs/file')
  if (!tooLargeRoute) throw new Error('缺少日志文件路由')
  const tooLargeRes = response()
  await tooLargeRoute.handler({
    method: 'GET', headers: { 'sec-fetch-site': 'same-origin' },
    url: '/yuanshu-workbench/logs/file?name=host-2026-12-27.jsonl',
  }, tooLargeRes.res)
  expect(tooLargeRes.status()).toBe(413)
})
