/** 业务写代理验证：白名单方法、权限核对、同源限制、凭证转发与失败映射，不访问真实后台。 */
import { afterEach, expect, it, vi } from 'vitest'
import { registerBusinessWriteRoute } from '../src/business-data/register-business-write-route.ts'
import { resolveBusinessWrite } from '../src/business-data/write-policy.ts'

function setup(permissions: readonly string[] = ['shaoshi.business.procurement.orders:update'],
  operations: readonly { readonly method: string; readonly path: string; readonly permission: string }[] = [{
    method: 'PUT', path: '/api/v1/apps/shaoshi/purchase-orders/12/delivery', permission: 'shaoshi.business.procurement.orders:update',
  }]) {
  const routes: { handler: (req: unknown, res: unknown) => Promise<void> }[] = []
  const scope = {
    effect: (build: () => unknown) => { void build() },
    logger: { warn: () => { }, info: () => { } },
    webServer: { register: (route: { handler: (req: unknown, res: unknown) => Promise<void> }) => { routes.push(route) } },
  }
  registerBusinessWriteRoute(scope as never, 'https://backend.test', {
    operations: async () => operations.map(item => ({
      ...item, summary: '', operationId: 'op', params: [], action: 'update', render: 'form',
    })),
  }, { read: async () => ({ userId: 8, tenantId: '7', roles: [], permissions }) })
  const route = routes[0]!
  return {
    ask: async (payload: unknown, headers: Record<string, string> = {
      authorization: 'Bearer t', 'sec-fetch-site': 'same-origin', 'x-active-tenant': '7',
    }) => {
      let status = 0
      let body: string | undefined
      const encoded = typeof payload === 'string' ? payload : JSON.stringify(payload)
      const iterator = (async function* () { yield Buffer.from(encoded) })()
      await route.handler({
        method: 'POST', url: '/yuanshu-workbench/business-write', headers, iterator: () => iterator,
      }, { writeHead: (code: number) => { status = code }, end: (text: string | undefined) => { body = text } })
      return { status, body: body === undefined || body === '' ? undefined : JSON.parse(body) as unknown }
    },
  }
}

afterEach(() => { vi.unstubAllGlobals() })

it('白名单只允许已核对的业务写接口，拒绝删除、未知路径与非法标识', () => {
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/purchase-orders/12/delivery', 'PUT')?.permission)
    .toBe('shaoshi.business.procurement.orders:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/arrivals/9/receive', 'POST')?.permission)
    .toBe('shaoshi.business.procurement.deliveries:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/purchase-orders/12/delivery', 'POST')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/purchase-orders/0/delivery', 'PUT')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/purchase-orders/12/delivery?x=1', 'PUT')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/purchase-orders/12', 'DELETE')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/suppliers/12', 'PUT')?.permission).toBe('shaoshi.menu.suppliers:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/suppliers/0', 'PUT')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/invoices', 'POST')?.permission).toBe('shaoshi.business.finance.invoices:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/invoices/20', 'PUT')?.permission).toBe('shaoshi.business.finance.invoices:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/budgets', 'POST')?.permission).toBe('shaoshi.business.finance.budgets:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/budgets/9', 'PUT')?.permission).toBe('shaoshi.business.finance.budgets:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/milestones', 'POST')?.permission).toBe('shaoshi.business.project.milestones:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/milestones/4', 'PUT')?.permission).toBe('shaoshi.business.project.milestones:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/deliveries', 'POST')?.permission).toBe('shaoshi.business.service.deliveries:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/deliveries/6', 'PUT')?.permission).toBe('shaoshi.business.service.deliveries:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/inspections/7', 'PUT')?.permission).toBe('shaoshi.business.quality.inspections:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/payment-requests/5/receipts', 'POST')?.permission).toBe('shaoshi.business.finance.payments:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/expense-reports', 'POST')?.permission).toBe('shaoshi.business.finance.payments:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/expense-reports/12/lines', 'POST')?.permission).toBe('shaoshi.business.finance.payments:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/expense-reports/12/submit', 'POST')?.permission).toBe('shaoshi.business.finance.payments:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/expense-reports/0/lines', 'POST')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/expense-reports/12/payment', 'POST')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/tasks/3', 'PUT')?.permission).toBe('shaoshi.business.project.tasks:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/tasks/0', 'PUT')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects', 'POST')?.permission).toBe('shaoshi.business.project.projects:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007', 'PUT')?.permission).toBe('shaoshi.business.project.projects:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/tasks', 'POST')?.permission).toBe('shaoshi.business.project.tasks:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/risks', 'POST')?.permission).toBe('shaoshi.business.project.risks:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/changes', 'POST')?.permission).toBe('shaoshi.business.project.changes:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/gates', 'POST')?.permission).toBe('shaoshi.business.project.gates:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/acceptances', 'POST')?.permission).toBe('shaoshi.business.service.acceptances:create')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/acceptances/5', 'PUT')?.permission).toBe('shaoshi.business.service.acceptances:update')
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007/tasks/3', 'DELETE')).toBeUndefined()
  expect(resolveBusinessWrite('/api/v1/apps/shaoshi/projects/PRJ-2026-007', 'DELETE')).toBeUndefined()
})

it('授权员工经同源代理提交 JSON 写请求并返回后台 data', async () => {
  const fetchMock = vi.fn(async (url: URL, init: RequestInit) => {
    expect(String(url)).toBe('https://backend.test/api/v1/apps/shaoshi/purchase-orders/12/delivery')
    expect(init.method).toBe('PUT')
    expect(init.headers).toMatchObject({
      authorization: 'Bearer t', 'X-Active-Tenant': '7', 'content-type': 'application/json',
    })
    expect(init.body).toBe(JSON.stringify({ confirmed_delivery_date: '2026-12-20' }))
    return Response.json({ code: 200, data: { id: 12, confirmed_delivery_date: '2026-12-20' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  const { ask } = setup()
  const result = await ask({
    path: '/api/v1/apps/shaoshi/purchase-orders/12/delivery', method: 'PUT',
    body: { confirmed_delivery_date: '2026-12-20' },
  })
  expect(result).toEqual({ status: 200, body: { data: { id: 12, confirmed_delivery_date: '2026-12-20' } } })
})

it('权限不足、目录契约不一致、非同源与白名单外路径均拒绝且不发起后台请求', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const payload = { path: '/api/v1/apps/shaoshi/purchase-orders/12/delivery', method: 'PUT', body: { remark: 'x' } }
  expect((await setup([]).ask(payload)).status).toBe(403)
  expect((await setup().ask(payload, { authorization: 'Bearer t', 'sec-fetch-site': 'cross-site', 'x-active-tenant': '7' })).status).toBe(403)
  expect((await setup().ask({ ...payload, path: '/api/v1/apps/shaoshi/arrivals/9/receive', method: 'POST' })).status).toBe(409)
  expect((await setup().ask({ ...payload, method: 'DELETE' })).status).toBe(403)
  expect((await setup().ask({ ...payload, body: undefined })).status).toBe(400)
  expect((await setup().ask('{not-json')).status).toBe(400)
  expect(fetchMock).not.toHaveBeenCalled()
})

it('实时目录模板路径可与实际带标识请求匹配，且仍核对声明权限', async () => {
  const fetchMock = vi.fn(async () => Response.json({ code: 200, data: { id: 3 } }))
  vi.stubGlobal('fetch', fetchMock)
  const { ask } = setup(['shaoshi.business.project.tasks:update'], [{
    method: 'PUT', path: '/api/v1/apps/shaoshi/projects/{code}/tasks/{id}', permission: 'shaoshi.business.project.tasks:update',
  }])
  const ok = await ask({ path: '/api/v1/apps/shaoshi/projects/PRJ-2026-007/tasks/3', method: 'PUT', body: { name: '任务' } })
  expect(ok).toEqual({ status: 200, body: { data: { id: 3 } } })
  const denied = setup(['shaoshi.business.project.tasks:update'], [{
    method: 'PUT', path: '/api/v1/apps/shaoshi/projects/{code}/tasks/{id}', permission: 'shaoshi.business.quality.inspections:update',
  }])
  expect((await denied.ask({ path: '/api/v1/apps/shaoshi/projects/PRJ-2026-007/tasks/3', method: 'PUT', body: { name: '任务' } })).status).toBe(409)
})

it('后台业务码失败时返回可读错误且状态码映射正确', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 500, message: '订单状态已变化' })))
  const { ask } = setup()
  const result = await ask({ path: '/api/v1/apps/shaoshi/purchase-orders/12/delivery', method: 'PUT', body: {} })
  expect(result).toEqual({ status: 502, body: { error: '订单状态已变化' } })
})
