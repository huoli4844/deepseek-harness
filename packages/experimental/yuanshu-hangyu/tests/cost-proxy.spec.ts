/** 航宇宿主代理契约：登录态白名单只转发两个只读数据接口。 */
import { expect, it, vi } from 'vitest'
import { registerCostProxy } from '../src/cost-proxy.ts'
import { resolveDataRoute } from '../src/data-route.ts'

interface ProxyRequest {
  readonly method: string
  readonly url: string
}

interface ProxyResponse {
  writeHead(status: number, headers?: Readonly<Record<string, string>>): void
  end(body?: string): void
}

interface Route {
  readonly path: string
  readonly auth: string
  handler(req: ProxyRequest, res: ProxyResponse): Promise<void>
}

function fixture(): { readonly route: Route; readonly response: ProxyResponse; readonly statuses: number[]; readonly bodies: string[] } {
  let route: Route | undefined
  const statuses: number[] = []
  const bodies: string[] = []
  const response: ProxyResponse = {
    writeHead(status) { statuses.push(status) },
    end(body) { if (body !== undefined) bodies.push(body) },
  }
  const scope = {
    webServer: { register(value: Route) { route = value } },
    effect(callback: () => void) { callback() },
  }
  registerCostProxy({ inject(_keys: readonly string[], callback: (value: typeof scope) => void) { callback(scope) } } as never)
  if (route === undefined) throw new Error('航宇数据代理未注册')
  return { route, response, statuses, bodies }
}

it('数据路由要求登录且仅允许白名单概览查询', async () => {
  const { route, response, statuses } = fixture()
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
  vi.stubGlobal('fetch', fetcher)

  expect(route.auth).toBe('required')
  expect(route.path).toBe('/yuanshu-hangyu-data')
  await route.handler({ method: 'GET', url: '/yuanshu-hangyu-data/cost/overview' }, response)
  expect(statuses).toEqual([200])
  expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:8765/api/v1/hangyu/cost/overview', expect.anything())

  await route.handler({ method: 'GET', url: '/yuanshu-hangyu-data/manufacturing/overview' }, response)
  expect(statuses).toEqual([200, 200])
  expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:8765/api/v1/hangyu/manufacturing/overview', expect.anything())

  await route.handler({ method: 'GET', url: '/yuanshu-hangyu-data/cost/prototype-data' }, response)
  expect(statuses).toEqual([200, 200, 200])
  expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:8765/api/v1/hangyu/cost/prototype-data', expect.anything())

  await route.handler({ method: 'GET', url: '/yuanshu-hangyu-data/other' }, response)
  await route.handler({ method: 'POST', url: '/yuanshu-hangyu-data/cost/overview' }, response)
  expect(statuses).toEqual([200, 200, 200, 404, 405])
  expect(fetcher).toHaveBeenCalledTimes(3)
})

it('订单和工单查询只接受合法分页、筛选与业务编号', () => {
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/scenarios/schedule'))
    .toEqual({ upstream: '/api/v1/hangyu/manufacturing/scenarios/schedule' })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/scenarios?domains=schedule,metrics'))
    .toEqual({ upstream: '/api/v1/hangyu/manufacturing/scenarios?domains=schedule,metrics' })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/scenarios?domains=schedule,private'))
    .toEqual({ status: 400 })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/scenarios/metrics?q=1')).toEqual({ status: 400 })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/scenarios/secret')).toEqual({ status: 404 })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/orders?page=2&page_size=20&q=HY&status=in_progress'))
    .toEqual({ upstream: '/api/v1/hangyu/manufacturing/orders?page=2&page_size=20&q=HY&status=in_progress' })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/orders?sort_by=quantity&sort_dir=desc'))
    .toEqual({ upstream: '/api/v1/hangyu/manufacturing/orders?sort_by=quantity&sort_dir=desc' })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/work-orders/HY-WO_001'))
    .toEqual({ upstream: '/api/v1/hangyu/manufacturing/work-orders/HY-WO_001' })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/orders?page=0')).toEqual({ status: 400 })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/orders?page=1&page=2')).toEqual({ status: 400 })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/orders?unknown=1')).toEqual({ status: 400 })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/orders?sort_dir=random')).toEqual({ status: 400 })
  expect(resolveDataRoute('/yuanshu-hangyu-data/manufacturing/orders/../other')).toEqual({ status: 404 })
  expect(resolveDataRoute('/yuanshu-hangyu-data/cost/overview?q=HY')).toEqual({ status: 400 })
})

it('上游返回无效 JSON 时报告代理错误，不误报本机服务不可用', async () => {
  const { route, response, statuses } = fixture()
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('broken', {
    headers: { 'content-type': 'application/json' },
  })))
  await route.handler({ method: 'GET', url: '/yuanshu-hangyu-data/cost/overview' }, response)
  expect(statuses).toEqual([502])
})
