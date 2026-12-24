/** 判断当前登录租户是否为航宇入口；独立插件保持自包含，不加载平台核心浏览器构建产物。 */
export function isHangyuTenant(storage?: Pick<Storage, 'getItem'>): boolean {
  const source = storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)
  const tenant = source?.getItem('yuanshu-active-tenant')
  if (!source || typeof tenant !== 'string' || !/^[1-9]\d*$/u.test(tenant)) return false
  if (source.getItem('yuanshu-login-landing') === `${tenant}:yuanshu-hangyu`) return true
  return source.getItem('yuanshu-active-tenant-code') === 'hangyu'
    || source.getItem('yuanshu-active-tenant-name')?.trim() === '航宇智造'
}
