/** 对照云端汇总与明细解析所选项目的财务数据，不依赖展示组件。 */
import { listRegistrationProjects, requestProject } from './project-registration-api.ts'
import { boundedRead } from '../../shared/bounded-read.ts'
import type { BusinessRecord } from '../../shared/business-collection.ts'
import type { ProjectCost } from './budget-model.ts'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cents(value: unknown): bigint {
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('Missing amount')
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/u.exec(String(value))
  if (!match) throw new Error('Invalid amount')
  return BigInt((match[1] ?? '') + (match[2] ?? '') + (match[3] ?? '').padEnd(2, '0'))
}

function verifiedTotal(value: unknown, itemCount: number): bigint | null {
  if (itemCount > 0) return cents(value)
  try { return cents(value) === 0n ? 0n : null } catch { return null }
}

async function load(code: string, resource: 'budgets' | 'costs', signal: AbortSignal) {
  const data = await requestProject('/' + encodeURIComponent(code) + '/' + resource, signal)
  if (!record(data) || !record(data.summary) || !Array.isArray(data.items)) throw new Error('Invalid finance response')
  return { summary: data.summary, items: data.items as readonly unknown[] }
}

/** 使用预算接口返回的项目汇总，预算版本和分项由服务端处理；原始预算行用于行级更新。 */
export async function loadBudgets(code: string, signal: AbortSignal): Promise<{
  readonly categories: Map<string, bigint> | undefined
  readonly amount: bigint | null
  readonly committed: bigint | null
  readonly forecast: bigint | null
  readonly entries?: readonly BusinessRecord[] | undefined
}> {
  const { summary, items } = await load(code, 'budgets', signal)
  const categories = new Map<string, bigint>()
  for (const item of items) {
    if (!record(item) || item.budget_amount == null) break
    const key = typeof item.category === 'string' ? item.category.trim() : ''
    categories.set(key, (categories.get(key) ?? 0n) + cents(item.budget_amount))
  }
  const amount = verifiedTotal(summary.budget_total, items.length)
  const reconciled = items.every(item => record(item) && item.budget_amount != null)
    && [...categories.values()].reduce((total, v) => total + v, 0n) === amount
  return { categories: reconciled ? categories : undefined,
    amount,
    committed: verifiedTotal(summary.committed_total, items.length),
    forecast: verifiedTotal(summary.forecast_total, items.length),
    entries: items.filter(record) }
}

/** 统计采用成本接口总额，趋势按各笔成本的交易月归集。 */
export async function loadCosts(code: string, signal: AbortSignal) {
  const { summary, items } = await load(code, 'costs', signal)
  const costs = items.map((item): ProjectCost => {
    if (!record(item)) throw new Error('Invalid cost')
    const date = item.trans_date
    if (date != null && date !== '' && (typeof date !== 'string' || !/^\d{4}-(?:0[1-9]|1[0-2])-\d{2}/u.test(date))) throw new Error('Invalid cost date')
    return { category: typeof item.cost_category === 'string' ? item.cost_category.trim() : '', amount: cents(item.amount), date: typeof date === 'string' && date ? date.slice(0, 10) : null, month: typeof date === 'string' && date ? date.slice(0, 7) : null }
  })
  return { amount: verifiedTotal(summary.total, costs.length), costs }
}

/** 逐页读取当前账号的项目，并限制并行读取项目财务的数量。 */
export async function loadBudgetPortfolio(signal: AbortSignal, onProjects?: (projects: readonly [string, string][]) => void) {
  const projects = new Map<string, {
    readonly name: string
    readonly managerName: string
    readonly startDate: string
    readonly endDate: string
  }>()
  for (let page = 1; ; page++) {
    const result = await listRegistrationProjects('', page, signal)
    const before = projects.size
    for (const row of result.items) projects.set(row.code, { name: row.name, managerName: row.managerName ?? '',
      startDate: row.startDate ?? '', endDate: row.endDate ?? '' })
    onProjects?.([...projects].map(([code, project]) => [code, project.name]))
    if (projects.size >= result.total) break
    if (projects.size === before) throw new Error('Incomplete project list')
  }
  const list = [...projects.entries()]
  return boundedRead(list, 4, signal, async ([code, project], _index, taskSignal) => {
    const [budget, cost] = await Promise.allSettled([loadBudgets(code, taskSignal), loadCosts(code, taskSignal)])
    return { code, name: project.name, managerName: project.managerName,
      startDate: project.startDate, endDate: project.endDate,
      budget: budget.status === 'fulfilled' ? budget.value : undefined,
      cost: cost.status === 'fulfilled' ? cost.value : undefined }
  })
}
