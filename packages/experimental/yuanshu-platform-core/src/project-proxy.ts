/** 映射工作台的项目业务路由，限定路径和方法，不访问网络。 */

const prefix = '/yuanshu-workbench/projects'
const projectDetail = /^\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})$/u
const routePattern = new RegExp(
  '^/([A-Za-z0-9][A-Za-z0-9._-]{0,63})/'
  + '(labor-hours|equipment-hours|tasks|contracts|budgets|costs|finance-summary|purchase-orders|milestones|gates|stakeholders|documents|reports|risks|changes|deliveries|acceptances)'
  + '(?:/([1-9]\\d*))?$', 'u',
)

/** 解析项目业务路径。未知路径返回空值，已知路径保留允许的方法供代理校验。 */
export function projectProxyRoute(pathname: string): { readonly path: string; readonly methods: readonly string[] } | undefined {
  // 业务流程图谱、节点数量与人力流程均由少仕业务流程接口发布。
  if (/^\/yuanshu-workbench\/business-flows(?:\/[A-Za-z0-9][A-Za-z0-9-]{0,63}(?:\/counts)?)?$/u.test(pathname)) {
    return { path: `/api/v1/apps/shaoshi${pathname.slice('/yuanshu-workbench'.length)}`, methods: ['GET'] }
  }
  const dictionary = new RegExp('^/yuanshu-workbench/dicts/'
    + '(ss_cost_category|shaoshi_stage|shaoshi_status_59|shaoshi_gate_status|ss_project_(?:task_status|risk_level|risk_status|change_status|'
    + 'delivery_status|acceptance_status|acceptance_result)|ss_incoming_inspection_conclusion|shaoshi_status_131|'
    + 'ss_nonconformance_status|ss_quality_severity|ss_quality_exception_status)$', 'u').exec(pathname)
  if (dictionary) return { path: `/api/v1/dicts/${dictionary[1]}`, methods: ['GET'] }
  // 我的工作等通用工作台投影：只读 REST workbench 接口，不依赖未发布的 MCP 工具。
  if (/^\/yuanshu-workbench\/workbench\/(briefing|decision-queue|home|positions|position|navigator)$/u.test(pathname)) {
    return { path: `/api/v1/apps/shaoshi${pathname.slice('/yuanshu-workbench'.length)}`, methods: ['GET'] }
  }
  if (pathname === prefix) return { path: '/api/v1/apps/shaoshi/projects', methods: ['GET', 'POST'] }
  const daily = /^\/yuanshu-workbench\/daily-reports\/(calendar|\d{4}-\d{2}-\d{2})$/u.exec(pathname)
  if (daily) return {
    path: `/api/v1/apps/deepseek-harness/daily-reports/${daily[1]}`,
    methods: daily[1] === 'calendar' ? ['GET'] : ['GET', 'PUT'],
  }
  // 周报按用户每周一份，不再挂在项目路径下。
  if (pathname === '/yuanshu-workbench/weekly-reports') {
    return { path: '/api/v1/apps/deepseek-harness/weekly-reports', methods: ['GET', 'PUT'] }
  }
  if (pathname === '/yuanshu-workbench/weekly-reports/submit') {
    return { path: '/api/v1/apps/deepseek-harness/weekly-reports/submit', methods: ['POST'] }
  }
  if (!pathname.startsWith(prefix + '/')) return undefined
  const relative = pathname.slice(prefix.length)
  if (projectDetail.test(relative)) return { path: `/api/v1/apps/shaoshi/projects${relative}`, methods: ['GET'] }
  const match = routePattern.exec(relative)
  if (match === null) return undefined
  const [, code, resource, id] = match
  if (code === undefined || resource === undefined) return undefined
  if (resource === 'contracts') {
    if (id !== undefined) return undefined
    return { path: `/api/v1/apps/shaoshi/projects/${code}/contracts`, methods: ['GET', 'POST'] }
  }
  if (['risks', 'changes', 'deliveries', 'acceptances', 'finance-summary', 'purchase-orders', 'milestones', 'gates', 'stakeholders', 'documents', 'reports', 'equipment-hours'].includes(resource)) {
    if (id !== undefined) return undefined
    return { path: `/api/v1/apps/shaoshi/projects/${code}/${resource}`, methods: ['GET'] }
  }
  if (resource === 'tasks' || resource === 'budgets' || resource === 'costs') {
    if (id !== undefined) return undefined
    return { path: `/api/v1/apps/shaoshi/projects/${code}/${resource}`, methods: ['GET'] }
  }
  return {
    path: `/api/v1/apps/shaoshi${pathname.slice('/yuanshu-workbench'.length)}`,
    methods: id !== undefined ? ['PUT', 'DELETE'] : ['GET', 'POST'],
  }
}
