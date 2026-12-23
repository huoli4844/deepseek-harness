/** 客户端日志上报路由：同源校验、结构校验与写入句柄调用。 */
import { expect, it, vi } from 'vitest'
import { registerClientLogRoute, registerLogInfoRoute } from '../src/client-log-route.ts'

type Route = {
  path: string
  handler: (req: unknown, res: unknown) => Promise<void>
}

function setup() {
  const routes = new Map<string, Route>()
  const handle = { directory: '/tmp/yuanshu-logs', path: 'host.jsonl', appendClientLog: vi.fn() }
  const scope = {
    effect: (register: () => unknown) => { register() },
    webServer: { register: (route: Route) => { routes.set(route.path, route) } },
  }
  registerClientLogRoute(scope as never, handle)
  const route = routes.get('/yuanshu-workbench/logs/client')
  if (!route) throw new Error('缺少客户端日志路由')
  return { route, handle }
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
  const { route, handle } = setup()
  const { req, res, status } = request({ records: [{
    ts: '2026-12-23T14:00:00.000Z',
    level: 'warn',
    name: 'client-plugin',
    message: '页面提示',
  }] })
  await route.handler(req, res)
  expect(status()).toBe(204)
  expect(handle.appendClientLog).toHaveBeenCalledWith([{
    ts: '2026-12-23T14:00:00.000Z',
    level: 'warn',
    name: 'client-plugin',
    message: '页面提示',
  }])
})

it('拒绝非同源或格式错误的日志请求', async () => {
  const { route, handle } = setup()
  const forbidden = request({ records: [] }, { 'sec-fetch-site': 'cross-site' })
  await route.handler(forbidden.req, forbidden.res)
  expect(forbidden.status()).toBe(403)

  const invalid = request({ records: [{ ts: 'not-a-date', level: 'warn', name: 'x', message: 'y' }] })
  await route.handler(invalid.req, invalid.res)
  expect(invalid.status()).toBe(400)

  const broken = request('{')
  await route.handler(broken.req, broken.res)
  expect(broken.status()).toBe(400)

  expect(handle.appendClientLog).not.toHaveBeenCalled()
})

it('提供同源日志目录查询路由', async () => {
  const routes = new Map<string, Route>()
  const scope = {
    effect: (register: () => unknown) => { register() },
    webServer: { register: (route: Route) => { routes.set(route.path, route) } },
  }
  registerLogInfoRoute(scope as never, { directory: '/tmp/yuanshu-logs', path: 'host.jsonl', appendClientLog: vi.fn() })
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
