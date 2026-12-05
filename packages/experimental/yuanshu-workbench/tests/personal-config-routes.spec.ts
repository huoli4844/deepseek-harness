/** 验证个人配置代理只访问当前员工配置接口，拒绝跨站写入与非法路径。 */
import { afterEach, expect, it, vi } from 'vitest'
import { registerUserConfigRoutes } from '../src/user-config/routes.ts'
vi.mock('../src/employee.ts', () => ({ loadEmployee: async () => ({ tenantId: '2', tenantCode: 'demo', userId: 1 }) }))
afterEach(() => { vi.unstubAllGlobals() })
it('固定本人配置路径，POST 不带列表参数，写入不接受其它配置名称', async () => {
  let handler: (req: unknown, res: unknown) => Promise<void> = async () => {}
  const disposers: (() => void)[] = []
  const ctx = { effect: (run: () => () => void) => { disposers.push(run()) },
    logger: { warn: vi.fn() },
    webServer: { register: (route: { handler: typeof handler }) => { handler = route.handler; return () => {} } } }
  registerUserConfigRoutes(ctx as never, 'https://service.test')
  const request = vi.fn(async (_url: string) => Response.json({ code: 201, data: { id: 1 } }))
  vi.stubGlobal('fetch', request)
  const invoke = async (method: string, body: object, sameOrigin = true, url = '/') => {
    let status = 0
    await handler({ method, url, headers: { authorization: 'Bearer secret', 'x-active-tenant': '2',
      'sec-fetch-site': sameOrigin ? 'same-origin' : 'cross-site' },
    async *iterator() { yield JSON.stringify(body) } }, { writeHead: (value: number) => { status = value }, end: vi.fn() })
    return status
  }
  try {
    expect(await invoke('POST', { name: 'yuanshu-workbench-v1', config: { theme: 'light' } })).toBe(200)
    expect(request.mock.calls[0]?.[0]).toBe('https://service.test/api/v1/user/configs')
    expect(await invoke('PUT', { name: 'other', config: {} }, true, '/?id=1')).toBe(400)
    expect(await invoke('POST', {}, false)).toBe(403)
    expect(await invoke('GET', {}, true, '/?id=../bad')).toBe(400)
    expect(request).toHaveBeenCalledTimes(1)
  } finally { disposers.forEach((dispose) => { dispose() }) }
})
