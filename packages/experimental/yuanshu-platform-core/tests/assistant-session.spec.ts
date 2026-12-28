/** 工作台身份独立于日报，模拟后台拒绝全部日报请求。 */
import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { registerAssistantSessions } from '../src/assistant-session-routes.ts'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'

vi.mock('@deepseek-ai/dsh-session-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-session-store')>()
  return { ...actual, appendPluginRecord: vi.fn() }
})

afterEach(() => { vi.unstubAllGlobals() })

function setup(status = 200, events: readonly object[] = [
  { type: 'plugin:yuanshu-workbench/account-owner', ignorable: true, data: { user: 8, tenant: 7 } },
]) {
  let userId = 8
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('/user/me')) return Response.json({ data: { id: userId } }, { status })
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
  const session = { id: 'demo', header: {}, seq: 1 }
  const ctx = {
    effect: (fn: () => void) => { fn() },
    webServer: { register: (route: { handler: Handler }) => { handle = route.handler } },
    sessions: { list: () => [session], flush: vi.fn() },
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
  return { run, request, forms, setUser: (next: number) => { userId = next }, setSessionOwner, journal }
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

it('切换浏览器账号后撤销旧账号租约，旧会话重新绑定后使用新账号身份', async () => {
  const { run, forms, setUser } = setup()
  expect(await run('bind?session_id=demo&account=7:8')).toBe(200)
  expect(forms.require('demo').identity).toEqual({ user: 8, tenant: 7 })
  setUser(9)
  expect(await run('context')).toBe(200)
  expect(() => forms.require('demo')).toThrow()
  expect(await run('bind?session_id=demo')).toBe(200)
  expect(forms.require('demo').identity).toEqual({ user: 9, tenant: 7 })
})

it('租约长期有效，令牌刷新更新凭据，登出撤销当前账号租约', async () => {
  const { run, forms } = setup()
  expect(await run('bind?session_id=demo&account=7:8')).toBe(200)
  expect(await run('credential')).toBe(200)
  forms.rotateCredential({ user: 8, tenant: 7 }, { authorization: 'Bearer next', tenant: '7' })
  expect(forms.require('demo').credential.authorization).toBe('Bearer next')
  expect(() => forms.browser('demo', { authorization: 'Bearer test', tenant: '7' })).toThrow()
  expect(forms.require('demo').identity).toEqual({ user: 8, tenant: 7 })
  expect(await run('revoke')).toBe(200)
  expect(() => forms.require('demo')).toThrow()
})

it('只撤销其他账号的会话租约，保留当前账号的租约', () => {
  const forms = new BusinessForms(new WorkRecords('https://test.invalid'))
  const now = Date.now()
  forms.bind({ session: { id: 'old' } as never, identity: { user: 8, tenant: 7 },
    credential: { authorization: 'Bearer old', tenant: '7' }, verifiedAt: now })
  forms.bind({ session: { id: 'current' } as never, identity: { user: 9, tenant: 7 },
    credential: { authorization: 'Bearer current', tenant: '7' }, verifiedAt: now })
  forms.revokeOtherAccounts({ user: 9, tenant: 7 })
  expect(() => forms.require('old')).toThrow()
  expect(forms.require('current').identity).toEqual({ user: 9, tenant: 7 })
  forms.dispose()
})

it('无归属历史会话绑定后归当前账号所有', async () => {
  const { run, forms, journal } = setup(200, [{ type: 'user/message', data: {} }])
  expect(await run('bind?session_id=demo')).toBe(200)
  expect(forms.require('demo').identity).toEqual({ user: 8, tenant: 7 })
  expect(forms.require('demo').ownerBound).not.toBe(false)
  expect(journal.follow).toHaveBeenCalledTimes(1)
  expect(forms.sessions(forms.require('demo'))).toHaveLength(1)
})

it('查询租约不进入日报工作依据，也不能读取日报表单', async () => {
  const forms = new BusinessForms(new WorkRecords('https://test.invalid'))
  forms.bind({ session: { id: 'demo' } as never, identity: { user: 8, tenant: 7 },
    credential: { authorization: 'Bearer test', tenant: '7' }, verifiedAt: Date.now(), ownerBound: false })
  expect(forms.sessions(forms.require('demo'))).toEqual([])
  await expect(forms.existingDaily('demo', AbortSignal.timeout(5000))).rejects.toMatchObject({ status: 409 })
  forms.dispose()
})

it('已有其他账号归属的会话可由当前账号重新绑定', async () => {
  const { run, forms } = setup(200, [
    { type: 'plugin:yuanshu-workbench/account-owner', ignorable: true, data: { user: 9, tenant: 7 } },
  ])
  expect(await run('bind?session_id=demo&scope=query')).toBe(200)
  expect(forms.require('demo').identity).toEqual({ user: 8, tenant: 7 })
})
