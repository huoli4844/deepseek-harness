/** 将已获授权的项目财务快照转为稳定展示值。 */
import type { PortfolioMetric, PortfolioSnapshot } from './model.ts'

function formatMoney(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

/** 缺少正式数据时留空；不以项目合同额代替公司营业收入。 */
export function portfolioValue(snapshot: PortfolioSnapshot, metric: PortfolioMetric): string {
  if (snapshot === undefined) return '—'
  switch (metric) {
    case 'projects': return String(snapshot.projectCount)
    case 'active': return snapshot.activeProjects === undefined ? '—' : String(snapshot.activeProjects)
    case 'completed': return snapshot.completedProjects === undefined ? '—' : String(snapshot.completedProjects)
    case 'contracts': return formatMoney(snapshot.contractAmount)
    case 'budget': return formatMoney(snapshot.budgetTotal)
    case 'cost': return formatMoney(snapshot.actualCost)
    case 'margin': return formatMoney(snapshot.grossMargin)
    case 'marginRate': return snapshot.grossMarginRate === undefined ? '—' : `${snapshot.grossMarginRate.toFixed(2)}%`
    case 'paid': return formatMoney(snapshot.paidTotal)
    case 'committed': return formatMoney(snapshot.committedTotal)
    case 'forecast': return formatMoney(snapshot.forecastTotal)
    case 'invoiced': return formatMoney(snapshot.invoicedTotal)
    case 'laborHours': return formatMoney(snapshot.laborHours)
  }
}
