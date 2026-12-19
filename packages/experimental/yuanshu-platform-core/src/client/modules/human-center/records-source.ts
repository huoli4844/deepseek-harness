/** 读取人力资源各类单据的分页总数；通过限定路由调用后台，不读取单据敏感内容。 */

/** 人力中心展示的八类单据。 */
export type HumanRecordResource = 'candidates' | 'offers' | 'onboarding-tasks' | 'contracts'
  | 'performance-results' | 'training-records' | 'payroll-runs' | 'offboardings'

/** 单据数读取结果；失败项保留状态，避免把失败解释为零记录。 */
export interface HumanRecordCount {
  readonly resource: HumanRecordResource
  readonly total: number | undefined
  readonly state: 'ready' | 'denied' | 'failure'
}

const resources: readonly HumanRecordResource[] = [
  'candidates', 'offers', 'onboarding-tasks', 'contracts',
  'performance-results', 'training-records', 'payroll-runs', 'offboardings',
]

/** 八类单据总数读取失败时的占位结果，避免界面长期停留在加载中。 */
export function humanRecordFailureCounts(): readonly HumanRecordCount[] {
  return resources.map(resource => ({ resource, total: undefined, state: 'failure' }))
}

/** 分页只读首条以取 total；单个资源权限不足时不影响其余数据。 */
export async function fetchHumanRecordCounts(signal: AbortSignal,
  publish?: (data: readonly HumanRecordCount[]) => void): Promise<readonly HumanRecordCount[]> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) return resources.map(resource => ({ resource, total: undefined, state: 'denied' }))
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  const headers = new Headers({
    authorization: `Bearer ${token}`,
    'X-Active-Tenant': tenant,
  })
  const completed = new Map<HumanRecordResource, HumanRecordCount>()
  return Promise.all(resources.map(async (resource): Promise<HumanRecordCount> => {
    const result = await (async (): Promise<HumanRecordCount> => {
      try {
        const response = await fetch(`/yuanshu-workbench/organization/hr-records/${resource}?page=1&page_size=1`,
          { headers, signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) })
        if (response.status === 401 || response.status === 403) return { resource, total: undefined, state: 'denied' }
        if (!response.ok) return { resource, total: undefined, state: 'failure' }
        const body: unknown = await response.json()
        if (typeof body !== 'object' || body === null) return { resource, total: undefined, state: 'failure' }
        const code: unknown = Reflect.get(body, 'code')
        const data: unknown = Reflect.get(body, 'data')
        if ((code !== 0 && code !== 200) || typeof data !== 'object' || data === null) {
          return { resource, total: undefined, state: 'failure' }
        }
        const total: unknown = Reflect.get(data, 'total')
        return typeof total === 'number' && Number.isSafeInteger(total) && total >= 0
          ? { resource, total, state: 'ready' } : { resource, total: undefined, state: 'failure' }
      } catch {
        return { resource, total: undefined, state: 'failure' }
      }
    })()
    signal.throwIfAborted()
    // 令牌可能在启动时静默刷新；只按租户判断切换，避免同账号令牌轮换导致统计被丢弃。
    if (tenant !== (localStorage.getItem('yuanshu-active-tenant') ?? '')) throw new Error('Human tenant changed')
    completed.set(resource, result)
    publish?.(resources.flatMap((key) => { const row = completed.get(key); return row ? [row] : [] }))
    return result
  }))
}
