/** 工作台身份独立于日报，模拟后台拒绝全部日报请求。 */
import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { registerAssistantSessions } from '../src/assistant-session-routes.ts'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'

afterEach(() => { vi.unstubAllGlobals() })

function setup(status = 200, events: readonly object[] = [
  { type: 'plugin:yuanshu-workbench/account-owner', ignorable: true, data: { user: 8, tenant: 7 } },
]) {
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('/user/me')) return Response.json({ data: { id: 8 } }, { status })
    if (url.endsWith('/user/tenants')) return Response.json({ data: { current: { id: 7, code: 'test' } } })
    if (url.includes('/weekly-reports?')) return Response.json({ data: { report: null } })
    return new Response(null, { status: 403 })
  })
  vi.stubGlobal('fetch', request)
  const forms = new BusinessForms(new WorkRecords('https://test.invalid'))
  const setSessionOwner = vi.fn(async () => undefined)
  const journal = { follow: vi.fn() }
  type Handler = (req: unknown, res: unknown) => Promise<void>
  let handle: Handler | undefined
  const ctx = {
    effect: (fn: () => void) => { fn() },
    webServer: { register: (route: { handler: Handler }) => { handle = route.handler } },
    sessions: { list: () => [{ id: 'demo', header: {}, seq: 1 }] },
    sessionQuery: { readSession: async () => ({ events: [...events] }) },
    get: (name: string) => name === 'sessionPersistenceSqlite' ? { setSessionOwner } : undefined,
    logger: { warn: vi.fn() },
  }
  registerAssistantSessions(ctx as never, 'https://test.invalid', { forms, journal: journal as never })
  const run = async (action: string, tenant = '7') => {
    const res = Object.assign(new EventEmitter(), { writeHead: vi.fn(), end: vi.fn() })
    await handle?.({ url: `/yuanshu-workbench/assistant-session/${action}`, method: action === 'context' ? 'GET' : 'POST',
      headers: { authorization: 'Bearer test', 'x-active-tenant': tenant, 'sec-fetch-site': 'same-origin' } }, res)
    return res.writeHead.mock.calls[0]?.[0] as number
  }
  return { run, request, forms, setSessionOwner, journal }
}

it('无日报权限仍能验证身份、绑定会话并读取本人周报', async () => {
  const { run, request, forms, setSessionOwner } = setup()
  expect(await run('context', 'test')).toBe(200)
  expect(await run('bind?session_id=demo&account=7:8')).toBe(200)
  expect(setSessionOwner).toHaveBeenCalledWith('demo', { tenant: 7, user: 8 })
  const signal = AbortSignal.timeout(5000)
  await expect(forms.existingWeekly('demo', '2026-12-07', signal)).resolves.toEqual({ version: 0 })
  expect(request.mock.calls.some(([url]) => url.includes('daily-reports'))).toBe(false)
  await expect(forms.dailyPermission(forms.require('demo'), signal)).rejects.toMatchObject({ status: 403 })
  expect(forms.require('demo').identity).toEqual({ user: 8, tenant: 7 })
})

it('拒绝租户或账号不一致的绑定，登录过期返回 401', async () => {
  const { run, forms } = setup()
  expect(await run('context', '9')).toBe(403)
  expect(await run('bind?session_id=demo&account=7:9')).toBe(403)
  expect(() => forms.require('demo')).toThrow()
  expect(await setup(401).run('context')).toBe(401)
})

it('无归属旧会话不能登记日报归属，但可建立不污染工作依据的查询租约', async () => {
  const { run, forms, journal, request } = setup(200, [{ type: 'user/message', data: {} }])
  expect(await run('bind?session_id=demo')).toBe(409)
  expect(() => forms.require('demo')).toThrow()
  expect(await run('bind?session_id=demo&scope=query')).toBe(200)
  expect(forms.require('demo').ownerBound).toBe(false)
  expect(forms.sessions(forms.require('demo'))).toEqual([])
  await expect(forms.existingDaily('demo', AbortSignal.timeout(5000))).rejects.toMatchObject({ status: 409 })
  expect(journal.follow).not.toHaveBeenCalled()
  expect(request.mock.calls.some(([url]) => url.includes('daily-reports'))).toBe(false)
})

it('已有其他账号归属的旧会话即使只申请查询租约也拒绝', async () => {
  const { run, forms } = setup(200, [
    { type: 'plugin:yuanshu-workbench/account-owner', ignorable: true, data: { user: 9, tenant: 7 } },
  ])
  expect(await run('bind?session_id=demo&scope=query')).toBe(409)
  expect(() => forms.require('demo')).toThrow()
})
