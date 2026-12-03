/** 汇总项目预算与成本，保持版本独立、交易月份和缺失日期，不依赖界面或网络。 */
import type { ProjectCost } from './budget-model.ts'

/** 趋势只使用有交易日期的成本，无日期记录单独汇总。 */
export function costSummary(costs: readonly ProjectCost[]) {
  const months = new Map<string, bigint>()
  let undatedAmount = 0n, undatedCount = 0
  for (const row of costs) {
    if (row.month) months.set(row.month, (months.get(row.month) ?? 0n) + row.amount)
    else { undatedCount++; undatedAmount += row.amount }
  }
  return { undatedCount, undatedAmount,
    months: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)) }
}

/** 以两位小数显示金额，空数据沿用工作台占位。 */
export function financeAmount(value: bigint | null | undefined): string {
  if (value == null) return '— — —'
  const abs = value < 0n ? -value : value
  return (value < 0n ? '-' : '') + (abs / 100n).toLocaleString('zh-CN') + '.' + String(abs % 100n).padStart(2, '0')
}

/** 为图表统一缩放金额，避免大额汇总转换成浮点数时出现无穷值；提示保留精确金额。 */
export function budgetCategoryChartPoints(categories: readonly (readonly [string, bigint])[]) {
  const largest = categories.reduce((max, [, value]) => {
    const magnitude = value < 0n ? -value : value
    return magnitude > max ? magnitude : max
  }, 0n)
  const scale = largest > BigInt(Number.MAX_SAFE_INTEGER) ? largest / 1_000_000n + 1n : 1n
  return categories.map(([label, amount]) => ({ label, value: Number(amount / scale), display: financeAmount(amount) }))
}

/** 金额从分汇总，空台账保留空态；失败的项目阻止对应组合指标展示。 */
export function budgetFigures(rows: Awaited<ReturnType<typeof import('./budget-api.ts').loadBudgetPortfolio>>, start: string, end: string) {
  const sum = (values: readonly (bigint | null | undefined)[]) => {
    const known = values.filter((v): v is bigint => typeof v === 'bigint')
    return values.includes(undefined) || !known.length ? null : known.reduce((a, b) => a + b, 0n)
  }
  const costs = rows.flatMap(row => row.cost?.costs ?? [])
  const selected = start || end ? costs.filter(row => row.date && (!start || row.date >= start) && (!end || row.date <= end)) : costs
  const planned = sum(rows.map(row => row.budget?.amount)), actual = sum(rows.map(row => row.cost?.amount))
  const costFailed = rows.some(row => !row.cost)
  return { planned, actual, committed: sum(rows.map(row => row.budget?.committed)), forecast: sum(rows.map(row => row.budget?.forecast)),
    balance: planned !== null && actual !== null ? planned - actual : null,
    period: costFailed || !costs.length ? null : selected.reduce((total, row) => total + row.amount, 0n),
    trend: costSummary(costFailed ? [] : selected), undated: costSummary(costFailed ? [] : costs),
    costFailed, budgetFailed: rows.some(row => !row.budget) }
}
