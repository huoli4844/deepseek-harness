/** 待办归属仅从已验证的登录身份或绑定会话取得。 */
import type { IncomingMessage } from 'node:http'
import { loadEmployeeProfile } from '../employee.ts'

type Tenant = 'hangyu' | 'standard'
type Owner = { key: string; tenant: Tenant }
const sessions = new Map<object, Owner>()

/** 只使用服务端返回的数值标识拼接存储分区。 */
export function todoOwner({ employee, tenantName }: Awaited<ReturnType<typeof loadEmployeeProfile>>): Owner {
  if (typeof tenantName !== 'string' || !tenantName.trim()) throw new Error('无法确认待办租户')
  return { key: `${employee.tenantId}-${employee.userId}`, tenant: tenantName.trim() === '航宇智造' ? 'hangyu' : 'standard' }
}

/** 会话成功绑定后长期保留归属，直到账号切换、登出或重新绑定覆盖。 */
export function bindTodoOwner(session: object, profile: Awaited<ReturnType<typeof loadEmployeeProfile>>) {
  sessions.delete(session)
  if (typeof profile.tenantName === 'string' && profile.tenantName.trim()) {
    sessions.set(session, todoOwner(profile))
  }
}

/** 账号切换后清除其他账号的待办会话归属。 */
export function revokeOtherTodoOwners(identity: { readonly user: number; readonly tenant: number }): void {
  const key = `${identity.tenant}-${identity.user}`
  for (const [session, owner] of sessions) {
    if (owner.key !== key) sessions.delete(session)
  }
}

/** 退出登录时清除当前账号的待办会话归属。 */
export function revokeTodoOwners(identity: { readonly user: number; readonly tenant: number }): void {
  const key = `${identity.tenant}-${identity.user}`
  for (const [session, owner] of sessions) {
    if (owner.key === key) sessions.delete(session)
  }
}

/** 为两套独立待办插件提供一致的身份校验。 */
export function createTodoIdentity(api: string) {
  return {
    async request(req: IncomingMessage, tenant: Tenant) {
      const active = req.headers['x-active-tenant']
      const authorization = req.headers.authorization
      if (!authorization || typeof active !== 'string' || !/^[1-9]\d*$/u.test(active)) return undefined
      const profile = await loadEmployeeProfile(api.replace(/\/+$/u, ''), { authorization, 'X-Active-Tenant': active }, AbortSignal.timeout(12_000))
      const owner = todoOwner(profile)
      if (profile.employee.tenantId !== active || owner.tenant !== tenant) return undefined
      return owner.key
    },
    session(session: object, tenant: Tenant) {
      const owner = sessions.get(session)
      if (!owner || owner.tenant !== tenant) throw new Error('请在当前租户的已授权会话中使用待办')
      return owner.key
    },
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context { yuanshuTodoIdentity: ReturnType<typeof createTodoIdentity> }
}
