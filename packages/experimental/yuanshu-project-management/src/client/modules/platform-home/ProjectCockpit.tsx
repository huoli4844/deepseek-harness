/** 项目驾驶舱：按项目经理每日推进动线组织核心指标、项目推进、近期关键节点与快捷办理。 */
import {
  IconClockOutlineRegular, IconGaugeOutlineRegular, IconLayersOutlineRegular, IconPlayOutlineRegular, IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ReactNode } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectHome } from './project-home-model.ts'
import type { PortfolioMetric } from './project-portfolio-viewmodel.ts'
import { projectPortfolioView } from './project-portfolio-viewmodel.ts'
import type { ProjectNavigationTarget } from './project-navigation.ts'
import { metricNavigation } from './project-navigation.ts'
import { personalSectionCounts, personalWorkbenchView } from './project-workbench-viewmodel.ts'
import { NodePanel, ProjectBoard } from './ProjectCockpitPanels.tsx'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import { ProjectQuickLinks } from './ProjectQuickLinks.tsx'
import css from './project-workbench.module.css'

/** 驾驶舱只保留项目经理每日最先核对的四个核心数字，完整指标留在项目分析。 */
const CORE_KPI_KEYS: readonly string[] = ['total', 'active', 'riskHigh', 'overdueMilestones']

const KPI_ICONS: Readonly<Record<string, ReactNode>> = {
  total: <IconLayersOutlineRegular size={14} aria-hidden />,
  active: <IconPlayOutlineRegular size={14} aria-hidden />,
  riskHigh: <IconWarningTriangleOutlineRegular size={14} aria-hidden />,
  overdueMilestones: <IconClockOutlineRegular size={14} aria-hidden />,
}

function CockpitHeader() {
  return <section className={css.cockpitHeader} aria-label="驾驶舱概况">
    <span className={css.cockpitHeaderIcon} aria-hidden><IconGaugeOutlineRegular size={18} /></span>
    <div className={css.cockpitHeaderMain}>
      <div className={css.cockpitTitleRow}>
        <h2>项目驾驶舱</h2>
        <span className={css.cockpitChip}>项目经理</span>
      </div>
      <p className={css.cockpitBrief}>聚焦项目推进、近期关键节点与每日办理</p>
    </div>
  </section>
}

function CockpitKpis({ metrics, onNavigate }: {
  readonly metrics: readonly PortfolioMetric[]
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
}) {
  return <section className={css.cockpitKpis} aria-label="项目关键指标">
    {metrics.map((metric) => {
      const target = metricNavigation(metric.key)
      const content = <>
        <span className={css.cockpitKpiHead}>
          <span className={css.cockpitKpiIcon} aria-hidden>
            {KPI_ICONS[metric.key] ?? <IconLayersOutlineRegular size={14} aria-hidden />}
          </span>
          <span className={css.cockpitKpiLabel}>{metric.label}</span>
        </span>
        {metric.value === undefined
          ? <MissingValue status={metric.status} source={metric.source} />
          : <strong className={css.cockpitKpiValue}>{metric.value}</strong>}
        {metric.value !== undefined && metric.hint !== undefined && <small className={css.cockpitKpiNote}>{metric.hint}</small>}
      </>
      return target !== undefined && onNavigate !== undefined
        ? <button type="button" key={metric.key} className={css.cockpitKpi} data-tone={metric.tone}
          title={`查看${metric.label}对应项目`} onClick={() => { onNavigate(target) }}>{content}</button>
        : <article key={metric.key} className={css.cockpitKpi} data-tone={metric.tone}>{content}</article>
    })}
  </section>
}

/**
 * 渲染项目驾驶舱：核心指标、项目推进、近期关键节点与快捷办理。
 * @param props - 本地化函数、首页数据与页签下钻回调。
 * @returns 项目驾驶舱元素。
 */
export function ProjectCockpit({ t, home, onNavigate }: {
  readonly t: WorkbenchT
  readonly home: ProjectHome
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
}) {
  const view = projectPortfolioView(home)
  const counts = personalSectionCounts(personalWorkbenchView(home).sections)
  const metrics = view.metrics.filter(metric => CORE_KPI_KEYS.includes(metric.key))
  return <div className={css.cockpit}>
    <CockpitHeader />
    <CockpitKpis metrics={metrics} onNavigate={onNavigate} />
    <div className={css.cockpitWorkspace}>
      <div className={css.cockpitColumn}>
        <ProjectBoard t={t} view={view} onNavigate={onNavigate} />
      </div>
      <div className={css.cockpitColumn}>
        <NodePanel view={view} onNavigate={onNavigate} />
        <ProjectQuickLinks onNavigate={onNavigate} counts={counts} />
      </div>
    </div>
  </div>
}
