/** 映射工作台的组织架构路由，限定路径和方法，不访问网络。 */

/** 组织架构查询接口：转发到本地后台后由后台携带同一凭证访问元枢。 */
export const ORGANIZATION_ROUTES: Readonly<Record<string, string>> = {
  '/yuanshu-workbench/organization/departments/tree': '/api/v1/departments/tree',
  '/yuanshu-workbench/organization/roles': '/api/v1/roles',
  '/yuanshu-workbench/organization/users': '/api/v1/users',
  '/yuanshu-workbench/organization/hr-overview/lifecycle': '/api/v1/apps/shaoshi/hr/lifecycle/overview',
  '/yuanshu-workbench/organization/hr-schema': '/api/v1/apps/shaoshi/hr/schema',
  '/yuanshu-workbench/organization/hr-business-flow': '/api/v1/apps/shaoshi/business-flows/hr',
  '/yuanshu-workbench/organization/hr-business-flow-counts': '/api/v1/apps/shaoshi/business-flows/hr/counts',
  '/yuanshu-workbench/organization/hr-records/candidates': '/api/v1/apps/shaoshi/hr/candidates',
  '/yuanshu-workbench/organization/hr-records/offers': '/api/v1/apps/shaoshi/hr/offers',
  '/yuanshu-workbench/organization/hr-records/onboarding-tasks': '/api/v1/apps/shaoshi/hr/onboarding-tasks',
  '/yuanshu-workbench/organization/hr-records/contracts': '/api/v1/apps/shaoshi/hr/contracts',
  '/yuanshu-workbench/organization/hr-records/performance-results': '/api/v1/apps/shaoshi/hr/performance-results',
  '/yuanshu-workbench/organization/hr-records/training-records': '/api/v1/apps/shaoshi/hr/training-records',
  '/yuanshu-workbench/organization/hr-records/payroll-runs': '/api/v1/apps/shaoshi/hr/payroll-runs',
  '/yuanshu-workbench/organization/hr-records/offboardings': '/api/v1/apps/shaoshi/hr/offboardings',
}

/** 人力单据资源路径：资源标识为受限小写短横线名称，由后台继续校验资源枚举与权限。 */
const HR_RECORD_PATTERN = /^\/yuanshu-workbench\/organization\/hr-records\/([a-z][a-z0-9-]{0,63})$/u
const HR_RECORD_ITEM_PATTERN = /^\/yuanshu-workbench\/organization\/hr-records\/([a-z][a-z0-9-]{0,63})\/([1-9]\d*)$/u
const HR_RECORD_OPTIONS_PATTERN = new RegExp(
  '^/yuanshu-workbench/organization/hr-records/([a-z][a-z0-9-]{0,63})'
  + '/options/([a-z][a-z0-9_]{0,63})$', 'u')
const HR_RECORD_OVERVIEW_PATTERN = /^\/yuanshu-workbench\/organization\/hr-records\/([a-z][a-z0-9-]{0,63})\/overview$/u
const HR_RECORD_HISTORY_PATTERN = /^\/yuanshu-workbench\/organization\/hr-records\/([a-z][a-z0-9-]{0,63})\/history\/([1-9]\d*)$/u

/** 组织成员写接口路径：按可选后缀转发到本地后台 /api/v1/users/{id}(/status|/roles)。 */
const ORGANIZATION_USER_WRITE_PATTERN = /^\/yuanshu-workbench\/organization\/users\/(\d+)(?:\/(status|roles))?$/u

/** 成员写接口允许的方法：status 仅 PUT，roles 仅 POST，无后缀支持 PUT/DELETE。 */
export function organizationWriteMethod(suffix: string | undefined, method: string): boolean {
  if (suffix === 'status') return method === 'PUT'
  if (suffix === 'roles') return method === 'POST'
  return method === 'PUT' || method === 'DELETE'
}

/** 路由决策：read 是同方法查询转发；write 是成员写转发；method 是方法不匹配；未匹配返回 undefined。 */
export type OrganizationProxyDecision =
  | { readonly type: 'read' | 'write'; readonly remote: string }
  | { readonly type: 'method'; readonly allow: string }

/**
 * 解析组织架构代理路径与请求方法。
 * GET 查询走固定路由表；成员写接口按数字 ID 与可选 status/roles 后缀转发；
 * 未知路径返回 undefined，方法不匹配返回 method 决策供代理回复 405。
 */
export function organizationProxyRoute(pathname: string, method: string): OrganizationProxyDecision | undefined {
  const hrOverview = HR_RECORD_OVERVIEW_PATTERN.exec(pathname)
  if (hrOverview !== null) {
    if (method !== 'GET') return { type: 'method', allow: 'GET' }
    return { type: 'read', remote: `/api/v1/apps/shaoshi/hr/${hrOverview[1] ?? ''}/overview` }
  }
  const hrHistory = HR_RECORD_HISTORY_PATTERN.exec(pathname)
  if (hrHistory !== null) {
    if (method !== 'GET') return { type: 'method', allow: 'GET' }
    return { type: 'read', remote: `/api/v1/apps/shaoshi/hr/${hrHistory[1] ?? ''}/history/${hrHistory[2] ?? ''}` }
  }
  const hrOptions = HR_RECORD_OPTIONS_PATTERN.exec(pathname)
  if (hrOptions !== null) {
    if (method !== 'GET') return { type: 'method', allow: 'GET' }
    return { type: 'read', remote: `/api/v1/apps/shaoshi/hr/${hrOptions[1] ?? ''}/options/${hrOptions[2] ?? ''}` }
  }
  const hrItem = HR_RECORD_ITEM_PATTERN.exec(pathname)
  if (hrItem !== null) {
    if (method !== 'PUT' && method !== 'DELETE') return { type: 'method', allow: 'PUT, DELETE' }
    return { type: 'write', remote: `/api/v1/apps/shaoshi/hr/${hrItem[1] ?? ''}/${hrItem[2] ?? ''}` }
  }
  const hrRecord = HR_RECORD_PATTERN.exec(pathname)
  if (hrRecord !== null) {
    if (method === 'GET') return { type: 'read', remote: `/api/v1/apps/shaoshi/hr/${hrRecord[1] ?? ''}` }
    if (method === 'POST') return { type: 'write', remote: `/api/v1/apps/shaoshi/hr/${hrRecord[1] ?? ''}` }
    return { type: 'method', allow: 'GET, POST' }
  }
  const userWrite = ORGANIZATION_USER_WRITE_PATTERN.exec(pathname)
  if (userWrite === null) {
    const target = ORGANIZATION_ROUTES[pathname]
    if (target === undefined) return undefined
    if (method !== 'GET') return { type: 'method', allow: 'GET' }
    return { type: 'read', remote: target }
  }
  const [, userID, suffix] = userWrite
  if (!organizationWriteMethod(suffix, method)) return { type: 'method', allow: 'PUT, POST, DELETE' }
  const suffixPath = suffix === undefined ? '' : `/${suffix}`
  return { type: 'write', remote: `/api/v1/users/${userID}${suffixPath}` }
}
