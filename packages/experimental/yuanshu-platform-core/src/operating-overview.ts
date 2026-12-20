/** 按当前员工授权读取运营模块覆盖情况；单模块失败不影响其他模块。 */

import { operatingList } from './operating-history.ts'

export interface OperatingOverview {
  readonly salesMonths?: readonly { readonly month: string; readonly amount: number }[]
  readonly customerRecords?: number
  readonly missingContacts?: number
  readonly supplierRecords?: number
  readonly materialRecords?: number
  readonly pendingSuppliers?: number
  readonly workCenters?: number
  readonly taskRecords?: number
  readonly riskRecords?: number
  readonly userRecords?: number
  readonly inventoryRecords?: number
  readonly inspectionRecords?: number
  readonly ncmOrders?: number
  readonly qualityExceptions?: number
  readonly employeeHeadcount?: number
  readonly monthlyDepartures?: number
  readonly contractDue60?: number
}

type Request = (input: URL, init: RequestInit) => Promise<{ ok: boolean; json(): Promise<unknown> }>

function object(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

async function read(api: string, path: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: Request): Promise<Record<string, unknown>> {
  const response = await request(new URL(path, api), {
    headers: { ...headers, accept: 'application/json' }, signal, redirect: 'error',
  })
  if (!response.ok) throw new Error('Operating source unavailable')
  const { items, total } = operatingList(await response.json())
  return { items, list: items, total }
}

async function readData(api: string, path: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: Request): Promise<Record<string, unknown>> {
  const response = await request(new URL(path, api), {
    headers: { ...headers, accept: 'application/json' }, signal, redirect: 'error',
  })
  if (!response.ok) throw new Error('Operating source unavailable')
  const body = object(await response.json())
  if (body === undefined) throw new Error('Operating envelope invalid')
  const code = body.code
  if (code !== undefined && ![0, 200, '0', '200'].includes(code as string)) throw new Error('Operating source failed')
  const data = object(body.data)
  if (data === undefined) throw new Error('Operating data invalid')
  return data
}

function count(data: Record<string, unknown>, key = 'items'): number {
  const total = data.total
  if (!Number.isSafeInteger(total) || typeof total !== 'number' || total < 0
    || !Array.isArray(data[key])) throw new Error('Operating list invalid')
  return total
}

function nonnegativeInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

/** 复用员工生命周期概览的阶段与月度指标口径，不自行推算缺失比例。 */
async function hrLifecycleOverview(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: Request): Promise<{
  employeeHeadcount: number
  monthlyDepartures?: number
  contractDue60?: number
}> {
  const data = await readData(api, '/api/v1/apps/shaoshi/hr/lifecycle/overview', headers, signal, request)
  if (!Array.isArray(data.stages)) throw new Error('Lifecycle stages invalid')
  const stages: readonly unknown[] = data.stages
  const statusCount = (status: string): number => {
    const matched = stages.find(item => object(item)?.status === status)
    if (matched === undefined) return 0
    const value = nonnegativeInteger(object(matched)?.count)
    if (value === undefined) throw new Error('Lifecycle count invalid')
    return value
  }
  const employeeHeadcount = ['PROBATION', 'REGULAR', 'CHANGING', 'RESIGNING']
    .reduce((sum, status) => sum + statusCount(status), 0)
  const metrics = object(data.metrics)
  if (metrics === undefined) throw new Error('Lifecycle metrics invalid')
  const metric = (key: string): number | undefined => {
    if (!(key in metrics)) return undefined
    const value = nonnegativeInteger(metrics[key])
    if (value === undefined) throw new Error('Lifecycle metric invalid')
    return value
  }
  const monthlyDepartures = metric('departures-month')
  const contractDue60 = metric('contract-due-60')
  return {
    employeeHeadcount,
    ...(monthlyDepartures === undefined ? {} : { monthlyDepartures }),
    ...(contractDue60 === undefined ? {} : { contractDue60 }),
  }
}

async function projectCodes(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: Request): Promise<readonly string[]> {
  const codes: string[] = []
  for (let page = 1; page <= 100; page++) {
    const data = await read(api, `/api/v1/apps/shaoshi/projects?page=${page}&page_size=200`, headers, signal, request)
    const total = count(data)
    const items = data.items
    if (!Array.isArray(items)) throw new Error('Project list invalid')
    for (const item of items) {
      const code = object(item)?.code
      if (typeof code !== 'string' || code === '') throw new Error('Project code invalid')
      codes.push(code)
    }
    if (codes.length >= total) return [...new Set(codes)]
    if (items.length === 0) throw new Error('Project list incomplete')
  }
  throw new Error('Project list exceeds limit')
}

async function projectRecordCounts(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: Request): Promise<{ tasks: number; risks: number }> {
  const codes = await projectCodes(api, headers, signal, request)
  let tasks = 0, risks = 0
  for (let index = 0; index < codes.length; index += 8) {
    const batch = codes.slice(index, index + 8)
    const rows = await Promise.all(batch.map(async (code) => {
      const path = `/api/v1/apps/shaoshi/projects/${encodeURIComponent(code)}`
      const [taskData, riskData] = await Promise.all([
        read(api, `${path}/tasks`, headers, signal, request),
        read(api, `${path}/risks`, headers, signal, request),
      ])
      return { tasks: count(taskData), risks: count(riskData) }
    }))
    for (const row of rows) { tasks += row.tasks; risks += row.risks }
  }
  return { tasks, risks }
}

/** 按签订日期汇总最近六个完整自然月，排除草稿和作废合同。 */
async function salesMonths(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: Request, now: Date) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
  const months = Array.from({ length: 6 }, (_, index) => ({
    month: new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 7 + index, 1)).toISOString().slice(0, 7),
    amount: 0,
  }))
  const seen = new Set<number>()
  for (let page = 1; page <= 100; page++) {
    const data = await read(api, `/api/v1/apps/shaoshi/contracts?page=${page}&page_size=200`, headers, signal, request)
    const total = count(data)
    if (!Array.isArray(data.items)) throw new Error('Invalid contracts')
    for (const item of data.items) {
      const row = object(item)
      if (!row || typeof row.id !== 'number' || seen.has(row.id) || typeof row.contract_type !== 'string') throw new Error('Invalid contract')
      seen.add(row.id)
      if (row.contract_type !== 'sales' || row.status === 'draft' || row.status === 'void') continue
      if (!['active', 'closed', 'completed', 'terminated'].includes(String(row.status))
        || typeof row.signed_date !== 'string' || !/^\d{4}-\d{2}-\d{2}/u.test(row.signed_date)) throw new Error('Incomplete signing date')
      const bucket = months.find(entry => entry.month === String(row.signed_date).slice(0, 7))
      if (!bucket) continue
      const value = row.total_amount
      if ((typeof value !== 'number' && !(typeof value === 'string' && value.trim())) || !Number.isFinite(Number(value))
        || Number(value) < 0) throw new Error('Invalid contract amount')
      bucket.amount += Number(value)
    }
    if (seen.size === total) return months
    if (!data.items.length || seen.size > total) throw new Error('Incomplete contracts')
  }
  throw new Error('Contract list exceeds limit')
}

/** 分页核对客户联系人及联系方式；缺字段时仅保留可确认的客户总数。 */
async function customerCoverage(api: string, headers: Readonly<Record<string, string>>, signal: AbortSignal, request: Request) {
  const ids = new Set<number>()
  let reachable = 0, complete = true
  for (let page = 1; page <= 100; page++) {
    const data = await read(api, `/api/v1/apps/shaoshi/customers?page=${page}&page_size=200`, headers, signal, request)
    const total = count(data)
    if (!Array.isArray(data.items)) throw new Error('Invalid customers')
    for (const item of data.items) {
      const row = object(item)
      if (!row || typeof row.id !== 'number' || ids.has(row.id)) throw new Error('Invalid customer')
      ids.add(row.id)
      const has = (key: string) => typeof row[key] === 'string' && row[key].trim().length > 0
      if (has('contact_person') && (has('contact_phone') || has('contact_email'))) reachable++
      else if (!['contact_person', 'contact_phone', 'contact_email'].every(key => Object.hasOwn(row, key))) complete = false
    }
    if (ids.size === total) return { customerRecords: total, ...(complete ? { missingContacts: total - reachable } : {}) }
    if (!data.items.length || ids.size > total) throw new Error('Incomplete customer list')
  }
  throw new Error('Customer list exceeds limit')
}

/** 查询任务、风险、后台用户和库存记录数；失败字段留空。 */
export async function loadOperatingOverview(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: Request = fetch, now = new Date()): Promise<OperatingOverview> {
  const resourceCount = (name: string, filter = '') => read(api, `/api/v1/apps/shaoshi/${name}?page=1&page_size=1${filter}`, headers, signal, request)
    .then(data => count(data))
  const [projects, users, inventory, sales, customers, suppliers, materials, centers, pending,
    inspections, ncmOrders, qualityExceptions, hrLifecycle] = await Promise.allSettled([
    projectRecordCounts(api, headers, signal, request),
    read(api, '/api/v1/users', headers, signal, request).then(data => count(data, 'list')),
    read(api, '/api/v1/apps/shaoshi/inventory?page=1&page_size=1', headers, signal, request).then(data => count(data)),
    salesMonths(api, headers, signal, request, now),
    customerCoverage(api, headers, signal, request),
    resourceCount('suppliers'), resourceCount('materials'), resourceCount('work-centers'), resourceCount('suppliers', '&admission_status=pending'),
    resourceCount('inspections'), resourceCount('ncm-orders'), resourceCount('quality-exceptions'),
    hrLifecycleOverview(api, headers, signal, request),
  ])
  return {
    ...(customers.status === 'fulfilled' ? customers.value : {}),
    ...(suppliers.status === 'fulfilled' ? { supplierRecords: suppliers.value } : {}),
    ...(materials.status === 'fulfilled' ? { materialRecords: materials.value } : {}),
    ...(pending.status === 'fulfilled' ? { pendingSuppliers: pending.value } : {}),
    ...(centers.status === 'fulfilled' ? { workCenters: centers.value } : {}),
    ...(sales.status === 'fulfilled' ? { salesMonths: sales.value } : {}),
    ...(projects.status === 'fulfilled' ? {
      taskRecords: projects.value.tasks, riskRecords: projects.value.risks,
    } : {}),
    ...(users.status === 'fulfilled' ? { userRecords: users.value } : {}),
    ...(inventory.status === 'fulfilled' ? { inventoryRecords: inventory.value } : {}),
    ...(inspections.status === 'fulfilled' ? { inspectionRecords: inspections.value } : {}),
    ...(ncmOrders.status === 'fulfilled' ? { ncmOrders: ncmOrders.value } : {}),
    ...(qualityExceptions.status === 'fulfilled' ? { qualityExceptions: qualityExceptions.value } : {}),
    ...(hrLifecycle.status === 'fulfilled' ? hrLifecycle.value : {}),
  }
}
