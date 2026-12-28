/**
 * 元枢企业只读请求边界。
 * 这里只负责同源代理、身份快照和响应形状，不负责业务展示、React 或具体业务规则。
 */
import { sameRefreshedAccess } from '../token-refresh.ts'

/** 判断响应是否为普通数据对象。 */
export function businessObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 业务读取失败；状态码仅供上层选择受限或失败状态。 */
export class BusinessReadError extends Error {
  constructor(readonly status: number) { super('Business read failed') }
}

/** 人力单据资源标识须为受限小写短横线名称，与宿主代理路由保持一致。 */
const HR_RESOURCE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u

/** 通过工作台同源代理读取当前员工和租户可见的业务数据。 */
export async function queryBusinessResource(resource: string,
  params: Readonly<Record<string, string>>, signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessReadError(401)
  const hrResource = resource === 'hr/{resource}' ? params.resource : undefined
  let url: string
  if (hrResource !== undefined) {
    if (!HR_RESOURCE_PATTERN.test(hrResource)) throw new BusinessReadError(400)
    const query = new URLSearchParams()
    for (const [name, value] of Object.entries(params)) {
      if (name !== 'resource') query.append(name, value)
    }
    url = `/yuanshu-workbench/organization/hr-records/${hrResource}${query.size === 0 ? '' : `?${query}`}`
  } else {
    const search = new URLSearchParams({ path: `/api/v1/apps/shaoshi/${resource}`, limit: '50', ...params })
    url = `/yuanshu-workbench/data-query?${search}`
  }
  const response = await fetch(url, {
    signal, cache: 'no-store', headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  })
  if (!sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new BusinessReadError(409)
  }
  if (!response.ok) throw new BusinessReadError(response.status)
  const raw: unknown = await response.json()
  if (!businessObject(raw) || !('data' in raw)) throw new Error('Invalid business response')
  if (hrResource !== undefined) {
    const code = raw.code
    if (code !== 0 && code !== 200 && code !== '0' && code !== '200') throw new Error('Invalid business response')
  }
  return raw.data
}

/** 将多页读取绑定到启动时的员工和租户，防止身份切换污染结果。 */
export function scopedBusinessRead(read = queryBusinessResource): typeof queryBusinessResource {
  if (read !== queryBusinessResource) return read
  const employee = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  return async (resource, params, signal) => {
    const unchanged = () => sameRefreshedAccess(employee, localStorage.getItem('workbench-client-token'))
      && tenant === localStorage.getItem('yuanshu-active-tenant')
    if (!unchanged()) throw new BusinessReadError(409)
    const result = await read(resource, params, signal)
    if (!unchanged()) throw new BusinessReadError(409)
    return result
  }
}
