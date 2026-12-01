/** 按当前凭据汇总可访问项目的财务字段；不读取合同明细，不推断公司账面现金流。 */

/** 项目组合财务快照；缺字段时对应指标为空。 */
export interface CeoFinanceSnapshot {
  readonly projectCount: number
  readonly activeProjects?: number
  readonly completedProjects?: number
  readonly budgetTotal?: number
  readonly contractAmount?: number
  readonly actualCost?: number
  readonly grossMargin?: number
  readonly paidTotal?: number
  readonly grossMarginRate?: number
  readonly committedTotal?: number
  readonly forecastTotal?: number
  readonly invoicedTotal?: number
  readonly laborHours?: number
}

interface ProjectRow { readonly code: string; readonly status?: string }
type FinanceRow = Readonly<Record<string, unknown>>
type FinanceRequest = (input: URL, init: RequestInit) => Promise<{ readonly ok: boolean; json(): Promise<unknown> }>

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

async function read(api: string, path: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: FinanceRequest): Promise<unknown> {
  const response = await request(new URL(path, api), {
    headers: { ...headers, accept: 'application/json' }, redirect: 'error', signal,
  })
  if (!response.ok) throw new Error('YuanShu finance unavailable')
  const body: unknown = await response.json()
  const envelope = record(body)
  if (envelope?.code !== 200 && envelope?.code !== 0) throw new Error('YuanShu finance response invalid')
  return envelope.data
}

async function projects(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: FinanceRequest): Promise<readonly ProjectRow[]> {
  const rows: ProjectRow[] = []
  for (let page = 1; page <= 100; page++) {
    const data = record(await read(api, `/api/v1/apps/shaoshi/projects?page=${page}&page_size=200`, headers, signal, request))
    if (!Array.isArray(data?.items) || typeof data.total !== 'number' || !Number.isSafeInteger(data.total)) {
      throw new Error('YuanShu project list invalid')
    }
    for (const item of data.items) {
      const project = record(item)
      const code = project?.code
      if (typeof code !== 'string' || code === '') throw new Error('YuanShu project code invalid')
      const status = project?.status
      rows.push({ code, ...(typeof status === 'string' && status !== '' ? { status } : {}) })
    }
    if (rows.length >= data.total) return rows
    if (data.items.length === 0) throw new Error('YuanShu project list incomplete')
  }
  throw new Error('YuanShu project list exceeds limit')
}

function sum(rows: readonly (FinanceRow | undefined)[], field: string): number | undefined {
  let total = 0
  for (const row of rows) {
    const value = row?.[field]
    const parsed = typeof value === 'number' || typeof value === 'string' && value.trim() !== ''
      ? Number(value) : Number.NaN
    if (!Number.isFinite(parsed)) return undefined
    total += parsed
  }
  return total
}

/** 读取完整授权项目集合并计算财务总额；单个项目失败时不补零。 */
export async function loadCeoFinance(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, request: FinanceRequest = fetch): Promise<CeoFinanceSnapshot | undefined> {
  try {
    const list = await projects(api, headers, signal, request)
    const finance: (FinanceRow | undefined)[] = []
    for (let index = 0; index < list.length; index += 4) {
      const batch = list.slice(index, index + 4)
      const results = await Promise.all(batch.map(async ({ code }) => {
        try {
          return record(await read(api, `/api/v1/apps/shaoshi/projects/${encodeURIComponent(code)}/finance-summary`,
            headers, signal, request))
        } catch { return undefined }
      }))
      finance.push(...results)
    }
    const contractAmount = sum(finance, 'contract_amount')
    const budgetTotal = sum(finance, 'budget_total')
    const actualCost = sum(finance, 'actual_cost')
    const paidTotal = sum(finance, 'paid_total')
    const grossMargin = sum(finance, 'gross_margin')
    const committedTotal = sum(finance, 'committed_total')
    const forecastTotal = sum(finance, 'forecast_total')
    const invoicedTotal = sum(finance, 'invoiced_total')
    const laborHours = sum(finance, 'labor_hours')
    return {
      projectCount: list.length,
      ...(list.every(project => project.status !== undefined) ? {
        activeProjects: list.filter(project => project.status === 'active').length,
        completedProjects: list.filter(project => project.status === 'completed').length,
      } : {}),
      ...(budgetTotal === undefined ? {} : { budgetTotal }),
      ...(contractAmount === undefined ? {} : { contractAmount }),
      ...(actualCost === undefined ? {} : { actualCost }),
      ...(grossMargin === undefined ? {} : { grossMargin }),
      ...(paidTotal === undefined ? {} : { paidTotal }),
      ...(committedTotal === undefined ? {} : { committedTotal }),
      ...(forecastTotal === undefined ? {} : { forecastTotal }),
      ...(invoicedTotal === undefined ? {} : { invoicedTotal }),
      ...(laborHours === undefined ? {} : { laborHours }),
      ...(grossMargin === undefined || contractAmount === undefined || contractAmount <= 0
        ? {} : { grossMarginRate: grossMargin / contractAmount * 100 }),
    }
  } catch {
    return undefined
  }
}
