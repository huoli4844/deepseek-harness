/** 待办归属仅从已验证的登录身份或绑定会话取得。 */
import type { IncomingMessage } from 'node:http'
import { loadEmployeeProfile } from '../employee.ts'

type Tenant = 'hangyu' | 'standard'
type Owner = { key: string; tenant: Tenant }
const sessions = new WeakMap<object, { owner: Owner; until: number }>()

/** 只使用服务端返回的数值标识拼接存储分区。 */
export function todoOwner({ employee, tenantName }: Awaited<ReturnType<typeof loadEmployeeProfile>>): Owner {
  if (typeof tenantName !== 'string' || !tenantName.trim()) throw new Error('无法确认待办租户')
  return { key: `${employee.tenantId}-${employee.userId}`, tenant: tenantName.trim() === '航宇智造' ? 'hangyu' : 'standard' }
}

/** 会话成功绑定后续期，未验证的旧会话不可访问个人待办。 */
export function bindTodoOwner(session: object, profile: Awaited<ReturnType<typeof loadEmployeeProfile>>) {
  sessions.delete(session)
  if (typeof profile.tenantName === 'string' && profile.tenantName.trim()) {
    sessions.set(session, { owner: todoOwner(profile), until: Date.now() + 120_000 })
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
      const lease = sessions.get(session)
      if (!lease || lease.until <= Date.now() || lease.owner.tenant !== tenant) throw new Error('请在当前租户的已授权会话中使用待办')
      return lease.owner.key
    },
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context { yuanshuTodoIdentity: ReturnType<typeof createTodoIdentity> }
}
