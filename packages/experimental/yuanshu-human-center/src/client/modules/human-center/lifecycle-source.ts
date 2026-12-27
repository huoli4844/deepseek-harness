/** 读取员工生命周期概览：经工作台同源代理获取原始响应，不推断业务指标。 */

/** 员工生命周期概览原始数据；由视图模型校验字段。 */
export type HrLifecycleOverview = unknown

/** 读取 Web 员工生命周期看板使用的同一后台接口。 */
export async function fetchHrLifecycleOverview(signal: AbortSignal): Promise<HrLifecycleOverview> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw new Error('YuanShu login required')
  const headers = new Headers({
    authorization: `Bearer ${token}`,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
  })
  const response = await fetch('/yuanshu-workbench/organization/hr-overview/lifecycle', { headers, signal })
  if (!response.ok) throw new Error(`HR lifecycle overview: ${response.status}`)
  const body: unknown = await response.json()
  const code: unknown = typeof body === 'object' && body !== null ? Reflect.get(body, 'code') : undefined
  if (code !== 0 && code !== 200) throw new Error('HR lifecycle overview: invalid response')
  if (typeof body !== 'object' || body === null) throw new Error('HR lifecycle overview: invalid envelope')
  const data: unknown = Reflect.get(body, 'data')
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('HR lifecycle overview: missing data')
  }
  return data
}
