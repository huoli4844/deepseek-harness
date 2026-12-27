/** 项目组合总览：以真实项目卡与聚合指标组成卡片式首页，缺失字段保持占位并标注来源。 */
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
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import type { WorkbenchTab } from './project-workbench-model.ts'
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

function ProjectTile({ t, project, onOpen }: {
  readonly t: WorkbenchT
  readonly project: PortfolioProject
  readonly onOpen?: ((code: string) => void) | undefined
}) {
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
        ? <span className={css.portfolioProjectMissing}><MissingValue status="pending" source="项目数据" /></span>
        : <span className={css.portfolioProgress}>
          <span className={css.portfolioProgressTrack}>
            <span style={{ width: `${clampPercent(project.progressPercent)}%` }} />
          </span>
          <small>{project.progressPercent}%</small>
        </span>}
      <span className={css.portfolioProjectFoot}>
        <span>下一节点：{project.nextMilestone ?? <MissingValue status="pending" source="项目数据" />}</span>
        {project.overdueMilestones !== undefined && project.overdueMilestones > 0 && (
          <em className={css.portfolioOverdue}>逾期 {project.overdueMilestones} 项</em>
        )}
      </span>
    </button>
  </li>
}

/**
 * 渲染项目组合总览卡片网格。
 * @param props - 本地化函数、首页数据、页签与项目选择回调。
 * @returns 项目组合总览元素。
 */
export function ProjectPortfolioOverview({ t, home, onOpenTab, onSelectProject, onOpenAnalysis }: {
  readonly t: WorkbenchT
  readonly home: ProjectHome
  readonly onOpenTab?: ((tab: WorkbenchTab) => void) | undefined
  readonly onSelectProject?: ((code: string) => void) | undefined
  readonly onOpenAnalysis?: (() => void) | undefined
}) {
  const view = projectPortfolioView(home)
  const openProject = (code: string) => {
    onSelectProject?.(code)
    onOpenTab?.('overview')
  }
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
        {onOpenTab !== undefined && (
          <button type="button" className={css.portfolioAction} onClick={() => { onOpenTab('overview') }}>
            项目总览<IconChevronRightOutlineRegular size={14} aria-hidden />
          </button>
        )}
      </div>
    </header>
    <div className={css.portfolioKpis} aria-label="项目关键指标">
      {view.metrics.map(metric => <article key={metric.key} className={css.portfolioKpi} data-tone={metric.tone}>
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
      </article>)}
    </div>
    <div className={css.portfolioGrid}>
      <section className={css.portfolioCard} aria-label="项目进度">
        <header className={css.portfolioCardHead}>
          <div><h3>项目进度</h3></div>
        </header>
        {!view.projectsAvailable
          ? <div className={css.missingBlock}>
            <MissingValue status="pending" source="项目数据" />
            <p className={css.muted}>当前未返回项目列表，暂不能展示项目进度。</p>
          </div>
          : view.projects.length === 0
            ? <p className={css.muted}>当前项目列表为空。</p>
            : <ul className={css.portfolioProjects} aria-label="项目进度列表">
              {view.projects.map(project => <ProjectTile key={project.code} t={t} project={project}
                onOpen={onSelectProject === undefined ? undefined : openProject} />)}
            </ul>}
      </section>
      <div className={css.portfolioSide}>
        <section className={css.portfolioCard} aria-label="项目关注事项">
          <header className={css.portfolioCardHead}>
            <div><h3>需要关注</h3></div>
          </header>
          <ul className={css.portfolioAttention}>
            {view.attention.map(item => <li key={item.key} className={css.portfolioAttentionRow} data-tone={item.tone}>
              <div>
                <strong>{item.label}</strong>
                {item.hint !== undefined && <small>{item.hint}</small>}
              </div>
              <div className={css.portfolioAttentionValue}>
                {item.value === undefined
                  ? <MissingValue status={item.status} source={item.source} />
                  : <b>{item.value}</b>}
              </div>
            </li>)}
          </ul>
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
