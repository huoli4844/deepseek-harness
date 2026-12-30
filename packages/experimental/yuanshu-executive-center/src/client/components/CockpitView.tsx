/**
 * 经营驾驶舱展示组件：重点指标卡、分组明细与 B/C 档待接入指标。
 *
 * 纯展示组件，不自行计算或补零；每个分组只展示视图模型返回的真实指标。
 */
import {
  IconCheckCircleOutlineRegular,
  IconFilesDiffOutlineRegular,
  IconGaugeOutlineRegular,
  IconListPenOutlineRegular,
  IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { CockpitModel, MetricGroupModel, MetricModel } from '../view-model.ts'
import { MetricCard, SectionNotice } from './Primitives.tsx'
import { SalesMonthsSection } from './SalesMonthsSection.tsx'
import css from '../executive.module.css'

/** 经营驾驶舱组件属性。 */
export interface CockpitViewProps {
  readonly model: CockpitModel
  readonly onRefresh?: (() => void) | undefined
}

/** 每个分组优先以重点指标卡展示的指标 id。 */
const PRIMARY_IDS: Readonly<Record<string, readonly string[]>> = {
  project: [
    'project-total', 'project-active', 'project-risk-high',
    'project-overdue-milestones', 'project-avg-progress', 'project-milestones',
  ],
  finance: [
    'finance-contract', 'finance-budget', 'finance-cost',
    'finance-margin', 'finance-margin-rate', 'finance-paid',
  ],
  overview: [
    'overview-suppliers', 'overview-materials', 'overview-inventory',
    'overview-customers', 'overview-tasks', 'overview-risks',
  ],
}

const PRIMARY_LIMIT = 6

function splitMetrics(group: MetricGroupModel): {
  readonly primary: readonly MetricModel[]
  readonly secondary: readonly MetricModel[]
} {
  const ids = PRIMARY_IDS[group.id]
  const preferred = ids === undefined ? [] : group.metrics.filter(metric => ids.includes(metric.id))
  const primary = preferred.length > 0 ? preferred : group.metrics.slice(0, PRIMARY_LIMIT)
  const chosen = new Set(primary.map(metric => metric.id))
  return { primary, secondary: group.metrics.filter(metric => !chosen.has(metric.id)) }
}

function toneOf(metric: MetricModel): 'accent' | 'warn' | 'danger' | 'neutral' {
  const value = metric.field.tier === 'ready' ? metric.field.value : undefined
  const isZero = value !== undefined && /^0(?:\s|$|[^\d.])/u.test(value)
  if (value === undefined || isZero) return 'neutral'
  if (metric.id.includes('risk')) return 'danger'
  if (metric.id.includes('overdue')) return 'warn'
  if (metric.id.includes('avg') || metric.id.includes('rate') || metric.id.includes('active')) return 'accent'
  return 'neutral'
}

/** 拆分数值与单位，避免长金额把单位挤到下一行。 */
function KpiValue({ value }: { readonly value: string }) {
  const parts = value.split(' ')
  if (parts.length < 2) return <strong className={css.cockpitKpiValue}>{value}</strong>
  const unit = parts[parts.length - 1]
  return <strong className={css.cockpitKpiValue}>
    {`${parts.slice(0, -1).join(' ')} `}<small>{unit}</small>
  </strong>
}

function iconOf(metricId: string) {
  if (metricId.includes('risk') || metricId.includes('overdue')) {
    return <IconWarningTriangleOutlineRegular size={18} aria-hidden />
  }
  if (metricId.includes('avg') || metricId.includes('rate')) {
    return <IconGaugeOutlineRegular size={18} aria-hidden />
  }
  if (metricId.includes('milestone')) {
    return <IconCheckCircleOutlineRegular size={18} aria-hidden />
  }
  if (metricId.includes('total') || metricId.includes('active') || metricId.includes('projects')) {
    return <IconListPenOutlineRegular size={18} aria-hidden />
  }
  return <IconFilesDiffOutlineRegular size={18} aria-hidden />
}

function fieldText(metric: MetricModel): string {
  return metric.field.tier === 'ready' && metric.field.value !== undefined ? metric.field.value : '— — —'
}

/** 渲染单个指标分组：重点指标卡 + 其余指标紧凑明细。 */
function CockpitGroup({ group }: { readonly group: MetricGroupModel }) {
  const { primary, secondary } = splitMetrics(group)
  const source = group.metrics[0]?.field.source
  return <section className={css.cockpitGroup} aria-label={group.title}>
    <header className={css.cockpitGroupHead}>
      <div>
        <h2 className={css.cockpitGroupTitle}>{group.title}</h2>
      </div>
      {source !== undefined && <span className={css.cockpitGroupSource}>来源：{source}</span>}
    </header>
    {group.state !== 'ready'
      ? <SectionNotice state={group.state} what={group.title} />
      : (
        <>
          <div className={css.cockpitKpis}>
            {primary.map(metric => <article key={metric.id} className={css.cockpitKpi} data-tone={toneOf(metric)}>
              <span className={css.cockpitKpiIcon} aria-hidden>{iconOf(metric.id)}</span>
              <div className={css.cockpitKpiBody}>
                <span>{metric.label}</span>
                <KpiValue value={fieldText(metric)} />
                {metric.field.value === undefined && <small>来源：{metric.field.source}</small>}
              </div>
            </article>)}
          </div>
          {secondary.length > 0 && <dl className={css.cockpitSecondary}>
            {secondary.map(metric => <div key={metric.id} className={css.cockpitSecondaryRow}>
              <dt>{metric.label}</dt>
              <dd>{fieldText(metric)}</dd>
            </div>)}
          </dl>}
        </>
      )}
  </section>
}

/**
 * 渲染经营驾驶舱。
 * @param props - 经营驾驶舱展示模型。
 * @returns 经营驾驶舱元素。
 */
export function CockpitView({ model, onRefresh }: CockpitViewProps) {
  const incomplete = model.groups.some(group => group.state !== 'ready'
    || (group.metrics.length > 0 && group.metrics.every(metric => metric.field.tier === 'ready' && metric.field.value === undefined)))
    || (model.salesMonths.state === 'ready' && model.salesMonths.rows.length === 0)
  return <div className={css.cockpit}>
    <section className={css.cockpitHero} aria-label="经营驾驶舱">
      <div className={css.cockpitHeroText}>
        <span className={css.cockpitHeroEyebrow}>经营工作台 · 经营驾驶舱</span>
        <h2 className={css.cockpitHeroTitle}>经营驾驶舱</h2>
      </div>
      {incomplete && onRefresh !== undefined && (
        <button type="button" className={css.cockpitRetry} onClick={onRefresh}>重新读取</button>
      )}
    </section>
    {model.groups.map(group => <CockpitGroup key={group.id} group={group} />)}
    <SalesMonthsSection model={model.salesMonths} />
    <section className={css.execMore} aria-label="更多信息与帮助 · 待接入指标（B / C 类）">
      <p className={css.execMoreTitle}>更多信息与帮助 · 待接入指标（B / C 类）</p>
      <div className={css.execMoreBody}>
        <div className={css.metricGrid}>
          {model.pending.map(metric => <MetricCard key={metric.id} metric={metric} />)}
        </div>
      </div>
    </section>
  </div>
}
