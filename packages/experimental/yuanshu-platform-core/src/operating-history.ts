/** 汇总员工可见的逐笔业务记录，为年度同比提供月度序列，不使用项目当前余额回推历史。 */
type Row = Record<string, unknown>
type Fetcher = (url: URL, init: RequestInit) => Promise<{ ok: boolean; json(): Promise<unknown> }>
const obj = (value: unknown): Row => typeof value === 'object' && value !== null ? value as Row : {}

/** 兼容业务列表与分页元数据的两种包装方式。 */
export function operatingList(raw: unknown) {
  const body = obj(raw), data = obj(body.data)
  if (body.code !== undefined && ![0, 200, '0', '200'].includes(body.code as string)) throw new Error('Business query failed')
  const items = [body.data, data.items, data.list, data.rows, data.records, body.items, body.list].find(Array.isArray)
  const value = data.total ?? obj(data.pagination).total ?? body.total ?? obj(body.pagination).total
  const total = typeof value === 'string' && /^\d+$/u.test(value) ? Number(value) : value
  if (!items || (total !== undefined && (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0))) {
    throw new Error('Invalid business page')
  }
  return { items: items.map(obj), total }
}

function aggregate(rows: readonly Row[], date: string, amount?: string) {
  const months: Record<string, number> = {}
  let excluded = 0
  for (const row of rows) {
    const rawDate = row[date]
    const month = typeof rawDate === 'string' && /^\d{4}-(0[1-9]|1[0-2])-\d{2}/u.test(rawDate) ? rawDate.slice(0, 7) : undefined
    const raw = amount ? row[amount] : 1
    const value = typeof raw === 'number' || typeof raw === 'string' && raw.trim() ? Number(raw) : NaN
    if (!month || !Number.isFinite(value)) { excluded++; continue }
    months[month] = (months[month] ?? 0) + value
  }
  return { months, excluded }
}

/** 对完整分页结果独立聚合，单个来源失败仅影响对应图。 */
export async function loadOperatingHistory(api: string, headers: Readonly<Record<string, string>>, signal: AbortSignal,
  request: Fetcher = fetch) {
  async function all(path: string) {
    const rows: Row[] = [], seen = new Set<string>()
    for (let page = 1; page <= 100; page++) {
      const url = new URL('/api/v1/apps/shaoshi/' + path, api)
      url.search = new URLSearchParams({ page: String(page), page_size: '100' }).toString()
      const response = await request(url, { headers, signal, redirect: 'error' })
      if (!response.ok) throw new Error('List unavailable')
      const { items, total } = operatingList(await response.json())
      for (const row of items) {
        const key = row.id ?? row.code
        if ((typeof key !== 'number' && typeof key !== 'string') || seen.has(String(key))) throw new Error('Unstable pagination')
        seen.add(String(key)); rows.push(row)
      }
      if (total === rows.length || total === undefined && items.length < 100) return rows
      if (!items.length || total !== undefined && rows.length > total) throw new Error('Incomplete list')
    }
    throw new Error('List exceeds limit')
  }
  const projects = all('projects')
  async function details(resource: string) {
    const rows: Row[] = [], list = await projects
    for (let i = 0; i < list.length; i += 4) {
      const batch = await Promise.all(list.slice(i, i + 4).map((row) => {
        if (typeof row.code !== 'string' || !row.code) throw new Error('Missing project')
        return all(`projects/${encodeURIComponent(row.code)}/${resource}`)
      }))
      for (const records of batch) rows.push(...records)
    }
    return rows
  }
  const queries = {
    costs: details('costs').then(rows => aggregate(rows, 'trans_date', 'amount')),
    hours: details('labor-hours').then(rows => aggregate(rows, 'work_date', 'hours')),
    projects: projects.then(rows => aggregate(rows.filter(row => row.actual_start_date), 'actual_start_date')),
    customers: all('customers').then(rows => aggregate(rows, 'created_at')),
    suppliers: all('suppliers').then(rows => aggregate(rows, 'created_at')),
    sales: details('contracts').then((rows) => {
      const unique = new Map(rows.map(row => [row.id, row]))
      return aggregate([...unique.values()].filter(row => row.contract_type === 'sales'
        && ['active', 'completed', 'closed', 'terminated'].includes(String(row.status))), 'signed_date', 'total_amount')
    }),
  }
  const result = await Promise.all(Object.entries(queries).map(async ([key, query]) => {
    try { return [key, await query] as const } catch { return [key, null] as const }
  }))
  return Object.fromEntries(result)
}
