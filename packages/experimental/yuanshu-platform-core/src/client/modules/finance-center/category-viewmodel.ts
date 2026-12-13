/** 汇总财务中心的项目预算分类；只处理已有项目快照，不访问接口或界面状态。 */
import type { FinanceProject } from './model.ts'

/** 保留原预算页的完整性约束，避免把部分项目分类误当作全量统计。 */
export function financeBudgetCategories(rows: readonly FinanceProject[]): readonly (readonly [string, bigint])[] | undefined {
  if (rows.some(row => !row.budget || (row.budget.amount !== null && !row.budget.categories))) return undefined
  const totals = new Map<string, bigint>()
  for (const row of rows) for (const [raw, amount] of row.budget?.categories ?? []) {
    const name = raw.replace(/\s*\[[a-f0-9]{16,64}\]$/iu, '').trim() || '其他'
    totals.set(name, (totals.get(name) ?? 0n) + amount)
  }
  return [...totals].sort(([a, x], [b, y]) => x === y ? a.localeCompare(b) : x > y ? -1 : 1)
}
