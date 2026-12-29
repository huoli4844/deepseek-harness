/** 项目组合总览：以真实项目卡与聚合指标组成卡片式首页，指标与关注项可下钻项目列表筛选。 */
import type { ReactNode } from 'react'
import {
  IconCheckCircleOutlineRegular,
  IconChevronRightOutlineRegular,
  IconClockOutlineRegular,
  IconFilesDiffOutlineRegular,
  IconGaugeOutlineRegular,
  IconLayersOutlineRegular,
  IconPlanOutlineRegular,
  IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchKey } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectHome } from './project-home-model.ts'
import type { PortfolioProject } from './project-portfolio-viewmodel.ts'
import { projectPortfolioView } from './project-portfolio-viewmodel.ts'
import { effectiveProjectMetrics } from './project-metrics.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import type { ProjectNavigationTarget } from './project-navigation.ts'
import { attentionNavigation, metricNavigation, nextNodeNavigation } from './project-navigation.ts'
import css from './project-workbench.module.css'

const KPI_ICONS: Readonly<Record<string, ReactNode>> = {
  total: <IconLayersOutlineRegular size={18} aria-hidden />,
  active: <IconGaugeOutlineRegular size={18} aria-hidden />,
  riskHigh: <IconWarningTriangleOutlineRegular size={18} aria-hidden />,
  avgProgress: <IconPlanOutlineRegular size={18} aria-hidden />,
  milestones: <IconCheckCircleOutlineRegular size={18} aria-hidden />,
  overdueMilestones: <IconClockOutlineRegular size={18} aria-hidden />,
}

const STAGE_KEYS: Record<string, WorkbenchKey> = {
  initiation: 'prj.stage.initiation', planning: 'prj.stage.planning', design: 'prj.stage.design',
  execution: 'prj.stage.execution', monitoring: 'prj.stage.monitoring', acceptance: 'prj.stage.acceptance',
  closure: 'prj.stage.closure',
}
const STATUS_KEYS: Record<string, WorkbenchKey> = {
  draft: 'prj.status.draft', active: 'prj.status.active', paused: 'prj.status.paused',
  completed: 'prj.status.completed', closed: 'prj.status.closed',
}
const RISK_KEYS: Record<string, WorkbenchKey> = {
  low: 'prj.risk.low', medium: 'prj.risk.medium', high: 'prj.risk.high',
}

function translated(t: WorkbenchT, map: Record<string, WorkbenchKey>, value: string | undefined): string {
  if (value === undefined) return '— — —'
  const key = map[value]
  return key === undefined ? value : t(key)
}

function clampPercent(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

function ProjectTile({ t, project, onOpen, showNextNode }: {
  readonly t: WorkbenchT
  readonly project: PortfolioProject
  readonly onOpen?: ((code: string) => void) | undefined
  readonly showNextNode: boolean
}) {
  const hasOverdue = project.overdueMilestones !== undefined && project.overdueMilestones > 0
  return <li>
    <button type="button" className={css.portfolioProject} data-tone={project.tone}
      disabled={onOpen === undefined} onClick={() => { onOpen?.(project.code) }}>
      <span className={css.portfolioProjectTop}>
        <strong>{project.name}</strong>
        <span className={css.portfolioProjectCode}>{project.code}</span>
      </span>
      <small className={css.portfolioProjectMeta}>
        {translated(t, STAGE_KEYS, project.stage)} · {translated(t, STATUS_KEYS, project.status)}
        {' · '}风险 {translated(t, RISK_KEYS, project.riskLevel)}
      </small>
      {project.progressPercent === undefined
        ? <span className={css.portfolioProjectMissing}><MissingValue status="pending" source="项目档案" /></span>
        : <span className={css.portfolioProgress}>
          <span className={css.portfolioProgressTrack}>
            <span style={{ width: `${clampPercent(project.progressPercent)}%` }} />
          </span>
          <small>{project.progressPercent}%</small>
        </span>}
      {(showNextNode || hasOverdue) && <span className={css.portfolioProjectFoot}>
        {showNextNode && <span>下一节点：{project.nextMilestone ?? <MissingValue status="pending" source="项目档案" />}</span>}
        {hasOverdue && <em className={css.portfolioOverdue}>逾期 {project.overdueMilestones} 项</em>}
      </span>}
    </button>
  </li>
}

/**
 * 渲染项目组合总览卡片网格。
 * @param props - 本地化函数、首页数据、页签下钻与项目分析切换回调。
 * @returns 项目组合总览元素。
 */
export function ProjectPortfolioOverview({ t, home, onNavigate, onOpenAnalysis }: {
  readonly t: WorkbenchT
  readonly home: ProjectHome
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
  readonly onOpenAnalysis?: (() => void) | undefined
}) {
  const view = projectPortfolioView(home)
  const projects = home.projects ?? []
  const showNextNode = view.projects.some(project => project.nextMilestone !== undefined)
  const openProject = (code: string) => { onNavigate?.({ tab: 'overview', projectFilter: 'all', projectCode: code }) }
  const attentionTarget = (key: string): ProjectNavigationTarget | undefined => key === 'nextNode'
    ? nextNodeNavigation(effectiveProjectMetrics(home.metrics, home.projects)?.nextNode?.project, projects)
    : attentionNavigation(key)
  return <section className={css.portfolio} aria-label="项目组合总览">
    <header className={css.portfolioHead}>
      <div>
        <h2>项目组合总览</h2>
      </div>
      <div className={css.portfolioActions}>
        {onOpenAnalysis !== undefined && (
          <button type="button" className={css.portfolioAction} onClick={onOpenAnalysis}>
            项目分析<IconChevronRightOutlineRegular size={14} aria-hidden />
          </button>
        )}
        {onNavigate !== undefined && (
          <button type="button" className={css.portfolioAction}
            onClick={() => { onNavigate({ tab: 'overview', projectFilter: 'all' }) }}>
            项目总览<IconChevronRightOutlineRegular size={14} aria-hidden />
          </button>
        )}
      </div>
    </header>
    <div className={css.portfolioKpis} aria-label="项目关键指标">
      {view.metrics.map((metric) => {
        const target = metricNavigation(metric.key)
        const content = <>
          <span className={css.portfolioKpiIcon} aria-hidden>
            {KPI_ICONS[metric.key] ?? <IconFilesDiffOutlineRegular size={18} aria-hidden />}
          </span>
          <div className={css.portfolioKpiBody}>
            <span>{metric.label}</span>
            {metric.value === undefined
              ? <MissingValue status={metric.status} source={metric.source} />
              : <strong>{metric.value}</strong>}
            {metric.hint !== undefined && <small>{metric.hint}</small>}
          </div>
        </>
        return target !== undefined && onNavigate !== undefined
          ? <button type="button" key={metric.key} className={`${css.portfolioKpi} ${css.portfolioKpiButton}`}
            data-tone={metric.tone} title={`查看${metric.label}对应项目`}
            onClick={() => { onNavigate(target) }}>{content}</button>
          : <article key={metric.key} className={css.portfolioKpi} data-tone={metric.tone}>{content}</article>
      })}
    </div>
    <div className={css.portfolioGrid}>
      <section className={css.portfolioCard} aria-label="项目进度">
        <header className={`${css.portfolioCardHead} ${css.portfolioCardHeadRow}`}>
          <div>
            <h3>项目进度</h3>
            {view.projectsAvailable && view.projectTotal > 0 && (
              <span>按风险与逾期优先展示 {view.projects.length} / {view.projectTotal} 个项目</span>
            )}
          </div>
          {view.hiddenProjectCount > 0 && onNavigate !== undefined && (
            <button type="button" className={css.attentionLink}
              onClick={() => { onNavigate({ tab: 'overview', projectFilter: 'all' }) }}>
              查看全部 {view.projectTotal} 个项目 →
            </button>
          )}
        </header>
        {!view.projectsAvailable
          ? <div className={css.missingBlock}>
            <MissingValue status="pending" source="项目档案" />
            <p className={css.muted}>当前工作台暂未返回项目列表，暂不能展示项目进度。</p>
          </div>
          : view.projects.length === 0
            ? <p className={css.muted}>当前项目列表为空。</p>
            : <>
              {!showNextNode && <p className={css.muted}>
                项目卡暂未提供下一节点明细：<MissingValue status="pending" source="项目档案" />
              </p>}
              <ul className={css.portfolioProjects} aria-label="项目进度列表">
                {view.projects.map(project => <ProjectTile key={project.code} t={t} project={project}
                  showNextNode={showNextNode} onOpen={onNavigate === undefined ? undefined : openProject} />)}
              </ul>
            </>}
      </section>
      <div className={css.portfolioSide}>
        <section className={css.portfolioCard} aria-label="项目关注事项">
          <header className={css.portfolioCardHead}>
            <div><h3>需要关注</h3></div>
          </header>
          <div className={css.portfolioAttention}>
            {view.attention.map((item) => {
              const target = attentionTarget(item.key)
              return <div key={item.key} className={css.portfolioAttentionRow} data-tone={item.tone}>
                <div>
                  <strong>{item.label}</strong>
                  {item.hint !== undefined && <small>{item.hint}</small>}
                </div>
                <div className={css.portfolioAttentionValue}>
                  {item.value === undefined
                    ? <MissingValue status={item.status} source={item.source} />
                    : <b>{item.value}</b>}
                  {target !== undefined && onNavigate !== undefined && <button type="button" className={css.attentionLink}
                    aria-label={`查看${item.label}`} onClick={() => { onNavigate(target) }}>查看项目 →</button>}
                </div>
              </div>
            })}
          </div>
        </section>
        <section className={css.portfolioCard} aria-label="项目资金与成本">
          <header className={css.portfolioCardHead}>
            <div><h3>资金与成本</h3></div>
          </header>
          <dl className={css.portfolioFinance}>
            {view.finance.map(item => <div key={item.key}>
              <dt>{item.label}</dt>
              <dd>{item.value === undefined
                ? <MissingValue status={item.status} source={item.source} />
                : item.value}</dd>
            </div>)}
          </dl>
        </section>
      </div>
    </div>
  </section>
}
