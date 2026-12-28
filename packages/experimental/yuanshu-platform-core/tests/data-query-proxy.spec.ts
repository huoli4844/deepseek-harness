/** 校验数据卡片查询代理：目录外路径拒绝、路径参数拼接、凭证转发与响应裁剪。 */
import { afterEach, expect, it, vi } from 'vitest'
import { registerDataQueryRoute } from '../src/business-data/register-data-query-route.ts'

/** 捕获注册路由并模拟请求/响应的测试壳。 */
function setup() {
  const routes: { handler: (req: unknown, res: unknown) => Promise<void> }[] = []
  const scope = {
    effect: (build: () => unknown) => { void build() },
    logger: { warn: () => { }, info: () => { } },
    webServer: { register: (route: { handler: (req: unknown, res: unknown) => Promise<void> }) => { routes.push(route) } },
  }
  registerDataQueryRoute(scope as never, 'https://backend.test', {
    reads: async () => [{ path: '/api/v1/apps/shaoshi/projects/{code}/tasks', operationId: 'listTasks',
      summary: '项目任务', tag: 'projects', permission: 'tasks.read', fields: [],
      params: [{ name: 'code', in: 'path', required: true, type: 'string', description: '' }] }],
  }, { read: async () => ({ userId: 8, tenantId: '7', roles: [], permissions: ['tasks.read'] }) })
  const route = routes[0]!
  return {
    ask: async (url: string, headers: Record<string, string> = { authorization: 'Bearer t', 'sec-fetch-site': 'same-origin', 'x-active-tenant': '7' }) => {
      let status = 0
      let body: string | undefined
      await route.handler(
        { method: 'GET', url, headers },
        { writeHead: (code: number) => { status = code }, end: (text: string | undefined) => { body = text } },
      )
      return { status, body: body === undefined || body === '' ? undefined : JSON.parse(body) as unknown }
    },
  }
}

afterEach(() => { vi.unstubAllGlobals() })

it('目录内路径把路径参数拼进上游地址，转发凭证并裁剪分页结构', async () => {
  const fetchMock = vi.fn(async (input: URL) => {
    expect(String(input)).toContain('/api/v1/apps/shaoshi/projects/EP01/tasks')
    // 目录未声明的分页参数应被忽略而不是拒绝。
    expect(String(input)).not.toContain('page_size')
    return Response.json({ success: true, data: { total: 3, items: [
      { id: 1, name: '任务A' }, { id: 2, name: '任务B' }, { id: 3, name: '任务C' },
    ] } })
  })
  vi.stubGlobal('fetch', fetchMock)
  const { ask } = setup()
  const result = await ask('/yuanshu-workbench/data-query?path='
    + encodeURIComponent('/api/v1/apps/shaoshi/projects/{code}/tasks') + '&code=EP01&page_size=50&limit=2')
  expect(result.status).toBe(200)
  expect(result.body).toEqual(expect.objectContaining({
    data: { total: 3, items: [{ id: 1, name: '任务A' }, { id: 2, name: '任务B' }] },
    labels: expect.objectContaining({}) as Record<string, string>,
  }))
})

it('目录外路径直接拒绝，不发起后台请求', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const { ask } = setup()
  const result = await ask('/yuanshu-workbench/data-query?path=' + encodeURIComponent('/api/v1/not-in-catalog'))
  expect(result.status).toBe(404)
  expect(fetchMock).not.toHaveBeenCalled()
})

it('缺少目录声明的路径参数时返回参数错误', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const { ask } = setup()
  const result = await ask('/yuanshu-workbench/data-query?path='
    + encodeURIComponent('/api/v1/apps/shaoshi/projects/{code}/tasks'))
  expect(result.status).toBe(400)
  expect(fetchMock).not.toHaveBeenCalled()
})

it('缺少鉴权或非同源请求被拒绝', async () => {
  const { ask } = setup()
  expect((await ask('/yuanshu-workbench/data-query?path=%2Fapi%2Fv1%2Ftenants', {})).status).toBe(401)
  expect((await ask('/yuanshu-workbench/data-query?path=%2Fapi%2Fv1%2Ftenants',
    { authorization: 'Bearer t', 'sec-fetch-site': 'cross-site' })).status).toBe(403)
})

it('业务详情包含items时保留订单头、税额及关联字段，不当作分页列表裁剪', async () => {
  const detail = { id: 8, tax_amount: 13, supplier_id: 6, total_amount: 100, items: [{ id: 1, amount: 100 }] }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 200, data: detail })))
  const { ask } = setup()
  const response = await ask('/yuanshu-workbench/data-query?path='
    + encodeURIComponent('/api/v1/apps/shaoshi/projects/{code}/tasks') + '&code=EP01&limit=1')
  expect(response.status).toBe(200)
  expect(response.body).toEqual({ data: detail, labels: {}, pagination: { supported: false } })
})

it('HTTP成功但业务码失败时拒绝数据，不把缺少总数的集合伪报为完整', async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json({ code: 500, message: '查询服务异常' }))
    .mockResolvedValueOnce(Response.json({ code: 200, data: { items: [{ id: 1 }] } }))
  vi.stubGlobal('fetch', request)
  const { ask } = setup()
  const url = '/yuanshu-workbench/data-query?path=' + encodeURIComponent('/api/v1/apps/shaoshi/projects/{code}/tasks') + '&code=EP01'
  expect((await ask(url)).status).toBe(502)
  const result = await ask(url)
  expect(result.body).toMatchObject({ data: { items: [{ id: 1 }] } })
  const body = result.body
  expect(body && typeof body === 'object' ? Reflect.get(Reflect.get(body, 'data'), 'total') : undefined).toBeUndefined()
})
