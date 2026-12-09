/** 企业分析协议的精确传输范围；不授予身份或写权限，不依赖网络、React 或运行时。 */
export const ENTERPRISE_BASE = '/api/v1/apps/deepseek-harness'
/** 正式只读 POST 路径；不能按命名空间、HTTP 方法或 A2UI 标记推断其他接口只读。 */
export const ENTERPRISE_QUERY = `${ENTERPRISE_BASE}/business-data/query`
/** 只有本协议的七条 GET 模板采用后台认证与租户绑定，不依赖原菜单权限。 */
export function enterpriseRead(path: string, method = 'GET'): boolean {
  if (method === 'POST') return path === ENTERPRISE_QUERY
  if (method !== 'GET') return false
  return [
    '/business-data/tables', '/business-data/tables/{table}', '/business-dictionaries', '/business-flows',
    '/business-flows/{key}', '/business-flows/{key}/nodes', '/business-flows/{key}/context',
  ].some(suffix => path === ENTERPRISE_BASE + suffix)
}
