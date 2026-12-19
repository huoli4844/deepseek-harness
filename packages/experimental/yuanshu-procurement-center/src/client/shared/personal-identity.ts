/* jscpd:ignore-start */
/** 当前员工身份与权限读取：只读取同源员工上下文，不依赖 React、业务模型或展示文案。 */
import { businessObject, BusinessReadError } from './business-read.ts'

/** 当前员工的身份与有效权限状态；权限为空数组表示明确无权限，null 表示后台未提供。 */
export type PersonalAccess =
  | { readonly state: 'loading' }
  | { readonly state: 'ready'; readonly userId: number; readonly permissions: readonly string[] | null }
  | { readonly state: 'denied' | 'failure' }

/** 读取当前员工标识与有效权限；缺少凭证或后台拒绝时抛出读取错误。 */
async function readAccess(signal: AbortSignal): Promise<{ readonly userId: number; readonly permissions: readonly string[] | null }> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessReadError(401)
  const response = await fetch('/yuanshu-workbench/employee-access', {
    method: 'POST', signal, cache: 'no-store',
    headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  })
  if (token !== localStorage.getItem('workbench-client-token') || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new BusinessReadError(409)
  }
  if (!response.ok) throw new BusinessReadError(response.status)
  const raw: unknown = await response.json()
  const data = businessObject(raw) ? raw.data : undefined
  const userId = businessObject(data) ? data.userId : undefined
  if (typeof userId !== 'number' || !Number.isSafeInteger(userId) || userId <= 0) throw new Error('Invalid business response')
  const rawPermissions = businessObject(data) ? data.permissions : undefined
  const permissions = Array.isArray(rawPermissions) && rawPermissions.every(item => typeof item === 'string')
    ? rawPermissions as readonly string[] : null
  return { userId, permissions }
}

/**
 * 读取当前登录员工标识，供个人业务工作台筛选分配给本人的事项。
 * @param signal - 请求取消信号。
 * @returns 当前登录员工的数字标识。
 */
export async function readCurrentEmployeeId(signal: AbortSignal): Promise<number> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessReadError(401)
  const response = await fetch('/yuanshu-workbench/assistant-session/context', {
    signal, cache: 'no-store', headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  })
  if (token !== localStorage.getItem('workbench-client-token') || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new BusinessReadError(409)
  }
  if (!response.ok) throw new BusinessReadError(response.status)
  const raw: unknown = await response.json()
  const data = businessObject(raw) ? raw.data : undefined
  const user = businessObject(data) ? data.user : undefined
  if (typeof user !== 'number' || !Number.isSafeInteger(user) || user <= 0) throw new Error('Invalid business response')
  return user
}

/** 将读取异常映射为身份状态，401/403 保持明确的受限状态。 */
function identityState(error: unknown): 'denied' | 'failure' {
  return error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure'
}

/**
 * 创建身份与权限读取器；可注入 fake 以验证降级与切换账号。
 * @param read - 读取当前员工身份与权限的实际实现。
 * @param label - 日志中用于区分业务中心的前缀。
 * @returns 返回身份状态而不抛出异常的读取函数。
 */
export function createAccessRead(read = readAccess, label = 'personal access'): (signal: AbortSignal) => Promise<PersonalAccess> {
  return async (signal: AbortSignal): Promise<PersonalAccess> => {
    try {
      const result = await read(signal)
      return { state: 'ready', userId: result.userId, permissions: result.permissions }
    } catch (error) {
      signal.throwIfAborted()
      console.error(`[yuanshu] ${label} failed`, error)
      return { state: identityState(error) }
    }
  }
}

/**
 * 创建仅读取员工标识的读取器，保持质量中心既有身份契约。
 * @param read - 员工标识读取实现。
 * @param label - 日志中用于区分业务中心的前缀。
 * @returns 返回身份状态而不抛出异常的读取函数。
 */
export function createIdentityRead(read = readCurrentEmployeeId, label = 'personal identity'): (signal: AbortSignal) => Promise<PersonalAccess> {
  return async (signal: AbortSignal): Promise<PersonalAccess> => {
    try {
      return { state: 'ready', userId: await read(signal), permissions: null }
    } catch (error) {
      signal.throwIfAborted()
      console.error(`[yuanshu] ${label} failed`, error)
      return { state: identityState(error) }
    }
  }
}

/**
 * 判断当前权限列表是否明确包含指定操作权限。
 * @param access - 当前员工身份与权限状态。
 * @param permission - 后台声明的权限编码。
 * @returns 权限已明确授予时返回 true；其余情况保持关闭。
 */
export function accessAllows(access: PersonalAccess | undefined, permission: string): boolean {
  return access?.state === 'ready' && access.permissions !== null && access.permissions.includes(permission)
}
/* jscpd:ignore-end */
