/** 租户插件同步后写入的航宇智造租户标记键。 */
export const HANGYU_TENANT_MARKER_KEY = 'yuanshu-tenant-hangyu'

/** 航宇租户标记读取；只用于客户端插件显隐，不构成认证或权限边界。 */
export function isHangyuTenant(storage?: Pick<Storage, 'getItem'>): boolean {
  const local = storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)
  if (!local) return false
  const tenantId = local.getItem('yuanshu-active-tenant')
  if (tenantId === null || !/^[1-9]\d*$/u.test(tenantId)) return false
  if (local.getItem('yuanshu-login-landing') === `${tenantId}:yuanshu-hangyu`
    || local.getItem(HANGYU_TENANT_MARKER_KEY) === tenantId) return true
  const tenantCode = local.getItem('yuanshu-active-tenant-code')
  const tenantName = local.getItem('yuanshu-active-tenant-name')?.trim()
  return tenantCode === 'hangyu' || tenantName === '航宇智造'
}

/** 保留旧登录落点查询名；仅用于与当前租户匹配的航宇入口。 */
export function prefersHangyuPanel(storage?: Pick<Storage, 'getItem'>): boolean {
  return isHangyuTenant(storage)
}
