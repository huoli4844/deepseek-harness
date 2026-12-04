/** 业务列表的同源授权读取与身份隔离；仅依赖浏览器网络，不依赖具体业务模块或 React。 */

/** 判断响应是否为普通数据对象。 */
export function businessObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 宿主代理传递的状态仅用于选择业务提示，不把技术地址返回界面。 */
export class BusinessReadError extends Error {
  constructor(readonly status: number) { super('Business read failed') }
}

/** 复用实时目录的权限代理，每次响应核对员工和租户未切换。 */
export async function queryBusinessResource(resource: string, params: Readonly<Record<string, string>>,
  signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessReadError(401)
  const search = new URLSearchParams({ path: `/api/v1/apps/shaoshi/${resource}`, limit: '50', ...params })
  const response = await fetch(`/yuanshu-workbench/data-query?${search}`, { signal, cache: 'no-store',
    headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant } })
  if (token !== localStorage.getItem('workbench-client-token') || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new BusinessReadError(409)
  }
  if (!response.ok) throw new BusinessReadError(response.status)
  const raw: unknown = await response.json()
  if (!businessObject(raw) || !('data' in raw)) throw new Error('Invalid business response')
  return raw.data
}

/** 将一次多页读取绑定同一员工和租户，防止翻页间切换身份后混入另一租户数据。 */
export function scopedBusinessRead(read = queryBusinessResource): typeof queryBusinessResource {
  if (read !== queryBusinessResource) return read
  const employee = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  return async (resource, params, signal) => {
    const unchanged = () => employee === localStorage.getItem('workbench-client-token')
      && tenant === localStorage.getItem('yuanshu-active-tenant')
    if (!unchanged()) throw new BusinessReadError(409)
    const result = await read(resource, params, signal)
    if (!unchanged()) throw new BusinessReadError(409)
    return result
  }
}
