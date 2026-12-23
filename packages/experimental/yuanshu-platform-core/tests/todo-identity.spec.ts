/** 待办身份校验不使用本地登录标记或者日报权限。 */
import { expect, it, vi } from 'vitest'
import { bindTodoOwner, createTodoIdentity, revokeOtherTodoOwners, revokeTodoOwners } from '../src/todos/identity.ts'

it.each(['航宇智造', '少仕'])('校验 %s 的请求归属、主会话和长期租约撤销', async (name) => {
  const service = createTodoIdentity('https://test.invalid')
  const session = {}
  const own = name === '航宇智造' ? 'hangyu' : 'standard'
  const other = own === 'standard' ? 'hangyu' : 'standard'
  const req = { headers: { authorization: 'Bearer test', 'x-active-tenant': '7' } }
  vi.useFakeTimers()
  vi.stubGlobal('fetch', async (url: string) => Response.json({ data: url.endsWith('/me')
    ? { id: 8 } : { current: { id: 7, code: 'test', name } } }))
  try {
    expect(await service.request(req as never, own)).toBe('7-8')
    expect(await service.request(req as never, other)).toBeUndefined()
    req.headers['x-active-tenant'] = '9'
    expect(await service.request(req as never, own)).toBeUndefined()
    bindTodoOwner(session, { employee: { userId: 8, tenantId: '7', tenantCode: 'test' }, tenantName: name, profile: {} })
    expect(service.session(session, own)).toBe('7-8')
    expect(() => service.session(session, other)).toThrow()
    expect(() => service.session({}, own)).toThrow()
    vi.advanceTimersByTime(120_001)
    expect(service.session(session, own)).toBe('7-8')
    revokeOtherTodoOwners({ user: 8, tenant: 7 })
    expect(service.session(session, own)).toBe('7-8')
    revokeTodoOwners({ user: 8, tenant: 7 })
    expect(() => service.session(session, own)).toThrow()
  } finally { vi.useRealTimers(); vi.unstubAllGlobals() }
})
