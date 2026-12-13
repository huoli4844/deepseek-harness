/** 根据岗位已有指标构造顶栏展示模型；线上缺少指标投影时不使用演示数字。 */
import type { RoleId } from '../../core/model.ts'
import type { RoleFixture } from '../../app/page-api.ts'
import { roleFixtures, roleIds } from '../../core/fixtures.ts'
import type { BriefingMetric, CeoFinanceSnapshot, HeaderMetric } from './model.ts'

const metricNumbers = [1, 2, 3, 4] as const

/** 首项是六周百分比序列，仅它具备可计算的上周差值。 */
function weeklyChange(trend: readonly number[]): HeaderMetric['change'] {
  const current = trend.at(-1), previous = trend.at(-2)
  if (current === undefined || previous === undefined || !Number.isFinite(current) || !Number.isFinite(previous)) return
  const difference = Math.round((current - previous) * 10) / 10
  return { direction: difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat',
    points: `${difference > 0 ? '+' : ''}${difference.toFixed(1)}` }
}

/** 为当前岗位生成四个指标；实时数据接入前显示空值及来源状态。 */
export function buildHeaderMetrics(role: RoleId, fixture: RoleFixture, live: boolean): readonly HeaderMetric[] {
  return metricNumbers.map((number, index) => ({
    labelKey: `${role}.metric${number}`,
    groupKey: `role.${role}`,
    value: live ? undefined : fixture.metrics[index],
    change: live || index !== 0 ? undefined : weeklyChange(fixture.trend),
    statusKey: live ? 'header.metric.pending' : index === 0 ? undefined : 'header.metric.demo',
  }))
}

/** 演示预览列出所有已定义岗位的全部指标，不随岗位选择器过滤。 */
export function buildAllDemoHeaderMetrics(): readonly HeaderMetric[] {
  return roleIds.flatMap(role => buildHeaderMetrics(role, roleFixtures[role], false))
}

/** 线上只展示岗位简报实际返回的指标，不补造环比或空缺项目。 */
export function buildLiveHeaderMetrics(kpis: readonly BriefingMetric[]): readonly HeaderMetric[] {
  return kpis.map(kpi => ({
    label: kpi.label,
    ...(kpi.position ? { group: kpi.position } : {}),
    value: kpi.value.toLocaleString('zh-CN'),
    change: undefined,
    statusKey: 'header.metric.source',
  }))
}

function amount(value: number | undefined): string | undefined {
  if (value === undefined) return undefined
  if (Math.abs(value) >= 10_000) return `¥${(value / 10_000).toLocaleString('zh-CN', { maximumFractionDigits: 1 })}万`
  return `¥${value.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`
}

/** CEO 财务预览仅使用完整授权项目的汇总字段；现金流缺收款口径时留空。 */
export function buildCeoFinanceMetrics(snapshot: CeoFinanceSnapshot | undefined): readonly HeaderMetric[] {
  const active = snapshot?.activeProjects, completed = snapshot?.completedProjects
  const budget = snapshot === undefined ? undefined : amount(snapshot.budgetTotal)
  const contract = snapshot === undefined ? undefined : amount(snapshot.contractAmount)
  const cost = snapshot === undefined ? undefined : amount(snapshot.actualCost)
  const gross = snapshot === undefined ? undefined : amount(snapshot.grossMargin)
  const paid = snapshot === undefined ? undefined : amount(snapshot.paidTotal)
  const margin = snapshot?.grossMarginRate
  const items = [
    { labelKey: 'header.finance.activeProjects', value: active === undefined ? undefined : String(active) },
    { labelKey: 'header.finance.completedProjects', value: completed === undefined ? undefined : String(completed) },
    { labelKey: 'header.finance.budgetTotal', value: budget },
    { labelKey: 'header.finance.contractAmount', value: contract },
    { labelKey: 'header.finance.actualCost', value: cost },
    { labelKey: 'header.finance.grossMargin', value: gross },
    { labelKey: 'header.finance.grossMarginRate', value: margin === undefined ? undefined : `${margin.toFixed(1)}%` },
    { labelKey: 'header.finance.paidTotal', value: paid },
    { labelKey: 'header.finance.netCashFlow', value: undefined },
  ] as const
  return items.map(item => ({ ...item, change: undefined,
    statusKey: item.labelKey === 'header.finance.netCashFlow' ? 'header.finance.cashPending'
      : item.value === undefined ? 'header.finance.pending'
        : item.labelKey === 'header.finance.activeProjects' || item.labelKey === 'header.finance.completedProjects'
          ? 'header.finance.projectListSource' : 'header.finance.projectSource' }))
}
