/** 报告日历概览头部：标题、视图切换与月度填报状态统计卡。 */
import type { ReactNode } from 'react'
import {
  IconCheckCircleOutlineRegular,
  IconClockOutlineRegular,
  IconFilesDiffOutlineRegular,
  IconListPenOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './report-overview.module.css'

/** 单张月度统计卡。 */
export interface ReportOverviewStat {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly hint?: string | undefined
  readonly tone: 'accent' | 'success' | 'warn' | 'neutral'
}

/** 报告概览头部属性。 */
export interface ReportOverviewProps {
  readonly eyebrow: string
  readonly title: string
  readonly modeSwitcher?: ReactNode
  readonly stats: readonly ReportOverviewStat[]
}

const STAT_ICONS: readonly ReactNode[] = [
  <IconCheckCircleOutlineRegular key="check" size={18} aria-hidden />,
  <IconListPenOutlineRegular key="list" size={18} aria-hidden />,
  <IconClockOutlineRegular key="clock" size={18} aria-hidden />,
  <IconFilesDiffOutlineRegular key="files" size={18} aria-hidden />,
]

/**
 * 渲染日报/周报页面头部与月度统计卡。
 * @param props - 栏目名、标题、副标题、视图切换与统计卡列表。
 * @returns 报告概览头部元素。
 */
export function ReportOverview({ eyebrow, title, modeSwitcher, stats }: ReportOverviewProps) {
  return <section className={css.hero} aria-label={title}>
    <div className={css.heroTop}>
      <div className={css.heroText}>
        <span className={css.eyebrow}>{eyebrow}</span>
        <h1 className={css.title}>{title}</h1>
      </div>
      {modeSwitcher !== undefined && <div className={css.actions}>{modeSwitcher}</div>}
    </div>
    <div className={css.kpis} aria-label="月度填报概览">
      {stats.map((stat, index) => <article key={stat.key} className={css.kpi} data-tone={stat.tone}>
        <span className={css.kpiIcon} aria-hidden>{STAT_ICONS[index % STAT_ICONS.length]}</span>
        <div className={css.kpiBody}>
          <span>{stat.label}</span>
          <strong>{stat.value}</strong>
          {stat.hint !== undefined && stat.hint !== '' && <small>{stat.hint}</small>}
        </div>
      </article>)}
    </div>
  </section>
}
