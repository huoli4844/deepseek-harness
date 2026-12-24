/** 校验登录令牌对应的员工租户，避免渲染进程指定任意租户目录。 */

/** 登录令牌已失效。 */
export class TenantSessionExpired extends Error {}

/** 无法从元枢后台确认员工身份。 */
export class TenantIdentityUnavailable extends Error {
  /** 元枢后台返回的状态码。 */
  readonly upstream: number | undefined

  constructor(upstream?: number) {
    super()
    this.upstream = upstream
  }
}

/** 登录账号不属于请求的租户。 */
export class TenantMismatch extends Error {}

/** 登录令牌确认的员工与租户身份。 */
export interface TenantIdentity {
  /** 员工标识。 */
  readonly userId: string
  /** 租户数值标识。 */
  readonly tenantId: string
  /** 租户编码。 */
  readonly tenantCode: string
}

function field(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) return undefined
  return (value as Record<string, unknown>)[key]
}

function tenantFromResponses(userBody: unknown, tenantBody: unknown): TenantIdentity | undefined {
  for (const body of [userBody, tenantBody]) {
    const code = field(body, 'code')
    if (code !== undefined && code !== 0 && code !== 200) return undefined
  }
  const userId = field(field(userBody, 'data'), 'id')
  const current = field(field(tenantBody, 'data'), 'current')
  const tenantId = field(current, 'id')
  const tenantCode = field(current, 'code')
  if (typeof userId !== 'number' || !Number.isSafeInteger(userId) || userId <= 0 ||
      typeof tenantId !== 'number' || !Number.isSafeInteger(tenantId) || tenantId <= 0 ||
      typeof tenantCode !== 'string' || tenantCode === '') return undefined
  return { userId: String(userId), tenantId: String(tenantId), tenantCode }
}

/**
 * 用登录令牌向元枢后台确认当前员工和租户。
 * @param api - 元枢 API 基础地址，不含末尾斜杠。
 * @param authorization - Bearer 令牌。
 * @param tenant - 请求中的租户标识。
 * @param signal - 请求超时与取消信号。
 * @returns 已校验的员工与租户身份。
 * @throws {@link TenantSessionExpired}、{@link TenantIdentityUnavailable} 或 {@link TenantMismatch}。
 */
export async function verifyTenant(api: string, authorization: string, tenant: string, signal: AbortSignal): Promise<TenantIdentity> {
  const headers = { authorization, 'X-Active-Tenant': tenant }
  const [user, tenants] = await Promise.all([
    fetch(`${api}/api/v1/user/me`, { headers, signal, redirect: 'error' }),
    fetch(`${api}/api/v1/user/tenants`, { headers, signal, redirect: 'error' }),
  ])
  if (user.status === 401 || tenants.status === 401) throw new TenantSessionExpired()
  if (!user.ok || !tenants.ok) throw new TenantIdentityUnavailable(!user.ok ? user.status : tenants.status)
  const bodies: [unknown, unknown] = await Promise.all([user.json(), tenants.json()])
  const resolved = tenantFromResponses(...bodies)
  if (resolved === undefined) throw new TenantIdentityUnavailable()
  if (tenant !== resolved.tenantId && tenant !== resolved.tenantCode) throw new TenantMismatch()
  return resolved
}
