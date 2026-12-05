/** 个人页数据查询入口：读取完整授权分页后才交付聚合，不将截断集合当作公司总量，不依赖 React。 */
import type { PersonalWidget } from './model.ts'
import { sameRefreshedAccess } from '../../token-refresh.ts'

/** 列表取数结果，total 来源必须明确；标签不影响原字段值。 */
export interface WidgetData {
  readonly rows: readonly Readonly<Record<string, unknown>>[]
  readonly total: number
  readonly labels: Readonly<Record<string, string>>
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function extract(payload: unknown) {
  if (!record(payload)) throw new Error('数据响应格式不正确')
  const data = payload.data
  const raw = Array.isArray(data) ? data : record(data) ? data.items ?? data.list : undefined
  if (!Array.isArray(raw) || !raw.every(record)) throw new Error('此接口未返回可统计的记录列表')
  const total = Array.isArray(data) ? raw.length : record(data) ? data.total : undefined
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) throw new Error('接口缺少准确总数，无法确认统计范围')
  const labels = record(payload.labels) ? Object.fromEntries(Object.entries(payload.labels).filter((pair): pair is [string, string] => typeof pair[1] === 'string')) : {}
  return { rows: raw, total, labels, paginated: record(payload.pagination) && payload.pagination.supported === true }
}
/** 统计与表格都读取完整集合，最多一万条；总量变化、重复页、上限截断均明确失败。 */
export async function readWidgetData(widget: PersonalWidget, signal: AbortSignal, request = fetch): Promise<WidgetData> {
  const token = localStorage.getItem('workbench-client-token'), tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new Error('请先登录元枢')
  const same = () => sameRefreshedAccess(token, localStorage.getItem('workbench-client-token')) && tenant === localStorage.getItem('yuanshu-active-tenant')
  const rows: Record<string, unknown>[] = [], seen = new Set<string>()
  let expected: number | undefined
  for (let page = 1; page <= 200; page++) {
    signal.throwIfAborted()
    if (!same()) throw new Error('登录身份已变化，请重新打开页面')
    const params = new URLSearchParams({ ...widget.params, path: widget.path ?? '', limit: '50', page: String(page), page_size: '50' })
    const response = await request(`/yuanshu-workbench/data-query?${params}`, { signal, headers: {
      authorization: `Bearer ${localStorage.getItem('workbench-client-token')}`, 'X-Active-Tenant': tenant,
    } })
    const payload: unknown = await response.json()
    if (!response.ok) throw new Error('数据读取失败，请检查筛选条件、权限或稍后重试')
    signal.throwIfAborted()
    if (!same()) throw new Error('登录身份已变化，请重新打开页面')
    const result = extract(payload)
    if (expected !== undefined && expected !== result.total) throw new Error('读取期间总数发生变化，请刷新后重新统计')
    expected = result.total
    if (widget.view === 'stats' && widget.aggregate === 'count') return result
    for (const row of result.rows) {
      const identity = typeof row.id === 'string' || typeof row.id === 'number' ? `id:${row.id}` : JSON.stringify(row)
      if (seen.has(identity)) throw new Error('接口返回重复记录或重复分页，未展示不完整统计')
      seen.add(identity); rows.push(row)
    }
    if (rows.length === expected) return { rows, total: expected, labels: result.labels }
    if (rows.length > expected || !result.rows.length || !result.paginated) throw new Error('未能读取完整数据，无法展示准确统计，请缩小筛选范围')
  }
  throw new Error('数据超过完整读取上限，请缩小筛选范围')
}
