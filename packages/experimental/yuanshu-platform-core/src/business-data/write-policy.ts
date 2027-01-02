/** 业务写操作的显式白名单：限定路径、方法与权限，不依赖网络或界面。 */

/** 单条业务写操作规则；路径只接受数字标识，不接受查询串或其他资源。 */
export interface BusinessWriteRule {
  readonly method: 'POST' | 'PUT'
  readonly pattern: RegExp
  readonly permission: string
}

/** 已核对云端 OpenAPI 契约的写接口；未列入的路径一律拒绝。 */
export const BUSINESS_WRITE_RULES: readonly BusinessWriteRule[] = [
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/requisitions$/u, permission: 'shaoshi.business.procurement.requisitions:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/requisitions\/[1-9]\d*$/u, permission: 'shaoshi.business.procurement.requisitions:update' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/purchase-orders\/[1-9]\d*\/delivery$/u, permission: 'shaoshi.business.procurement.orders:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/purchase-orders\/[1-9]\d*\/followups$/u, permission: 'shaoshi.business.procurement.deliveries:create' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/arrivals\/[1-9]\d*\/receive$/u, permission: 'shaoshi.business.procurement.deliveries:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/stock-checks\/[1-9]\d*\/complete$/u, permission: 'shaoshi.business.quality.stock-checks:update' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/inspections\/[1-9]\d*$/u, permission: 'shaoshi.business.quality.inspections:update' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/ncm-orders\/[1-9]\d*$/u, permission: 'shaoshi.business.quality.exceptions:update' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/quality-exceptions\/[1-9]\d*$/u, permission: 'shaoshi.business.quality.exceptions:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/payment-requests\/[1-9]\d*\/receipts$/u, permission: 'shaoshi.business.finance.payments:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/expense-reports$/u, permission: 'shaoshi.business.finance.payments:create' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/expense-reports\/[1-9]\d*\/lines$/u, permission: 'shaoshi.business.finance.payments:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/expense-reports\/[1-9]\d*\/submit$/u, permission: 'shaoshi.business.finance.payments:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/invoices$/u, permission: 'shaoshi.business.finance.invoices:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/invoices\/[1-9]\d*$/u, permission: 'shaoshi.business.finance.invoices:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/budgets$/u, permission: 'shaoshi.business.finance.budgets:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/budgets\/[1-9]\d*$/u, permission: 'shaoshi.business.finance.budgets:update' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/suppliers\/[1-9]\d*$/u, permission: 'shaoshi.menu.suppliers:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects$/u, permission: 'shaoshi.business.project.projects:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u, permission: 'shaoshi.business.project.projects:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/tasks$/u, permission: 'shaoshi.business.project.tasks:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/tasks\/[1-9]\d*$/u, permission: 'shaoshi.business.project.tasks:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/risks$/u, permission: 'shaoshi.business.project.risks:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/risks\/[1-9]\d*$/u, permission: 'shaoshi.business.project.risks:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/changes$/u, permission: 'shaoshi.business.project.changes:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/changes\/[1-9]\d*$/u, permission: 'shaoshi.business.project.changes:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/gates$/u, permission: 'shaoshi.business.project.gates:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/gates\/[1-9]\d*$/u, permission: 'shaoshi.business.project.gates:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/milestones$/u, permission: 'shaoshi.business.project.milestones:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/milestones\/[1-9]\d*$/u, permission: 'shaoshi.business.project.milestones:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/deliveries$/u, permission: 'shaoshi.business.service.deliveries:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/deliveries\/[1-9]\d*$/u, permission: 'shaoshi.business.service.deliveries:update' },
  { method: 'POST', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/acceptances$/u, permission: 'shaoshi.business.service.acceptances:create' },
  { method: 'PUT', pattern: /^\/api\/v1\/apps\/shaoshi\/projects\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/acceptances\/[1-9]\d*$/u, permission: 'shaoshi.business.service.acceptances:update' },
]

/**
 * 查找当前路径与方法对应的写操作权限。
 * @param path - 云端接口路径，不含查询串。
 * @param method - 请求方法。
 * @returns 匹配的规则；未列入白名单时返回 undefined。
 */
export function resolveBusinessWrite(path: string, method: string): BusinessWriteRule | undefined {
  if (method !== 'POST' && method !== 'PUT') return undefined
  if (!path.startsWith('/api/v1/apps/shaoshi/') || path.includes('?') || path.includes('#')) return undefined
  return BUSINESS_WRITE_RULES.find(rule => rule.method === method && rule.pattern.test(path))
}
