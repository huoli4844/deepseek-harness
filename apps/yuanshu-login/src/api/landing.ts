/** 根据授权租户记录决定登录后的页面偏好；不代替认证或改变租户选择。 */
export interface LandingTenant {
  readonly id: number
  readonly name: string
}

/** 仅航宇智造租户进入航宇，其余租户使用 Harness 对话入口。 */
export function tenantLanding(tenant: LandingTenant): string {
  if (!Number.isSafeInteger(tenant.id) || tenant.id <= 0) throw new Error('租户标识无效')
  return `${tenant.id}:${tenant.name.trim() === '航宇智造' ? 'yuanshu-hangyu' : 'conversation'}`
}
