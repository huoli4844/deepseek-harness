/** 项目驾驶舱面板：项目推进清单与近期关键节点，只展示视图模型给出的真实字段。 */
import { IconAlarmClockOutlineRegular, IconFlatListOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchKey, WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PortfolioNode, PortfolioProject } from './project-portfolio-viewmodel.ts'
import { projectPortfolioView } from './project-portfolio-viewmodel.ts'
import type { ProjectNavigationTarget } from './project-navigation.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import css from './project-workbench.module.css'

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

type RiskTone = 'danger' | 'warn' | 'ok' | 'neutral'

type PortfolioView = ReturnType<typeof projectPortfolioView>

function translated(t: WorkbenchT, map: Record<string, WorkbenchKey>, value: string | undefined): string {
  if (value === undefined) return '— — —'
  const key = map[value]
  return key === undefined ? value : t(key)
}

function clampPercent(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

function riskTone(value: string | undefined): RiskTone {
  if (value === 'high') return 'danger'
  if (value === 'medium') return 'warn'
  if (value === 'low') return 'ok'
  return 'neutral'
}

function ProjectRow({ t, project, onOpen, showNext, showOverdue }: {
  readonly t: WorkbenchT
  readonly project: PortfolioProject
  readonly onOpen?: ((code: string) => void) | undefined
  readonly showNext: boolean
  readonly showOverdue: boolean
}) {
  const progress = project.progressPercent === undefined ? undefined : clampPercent(project.progressPercent)
  const nextText = project.nextMilestoneName === undefined
    ? undefined
    : `${project.nextMilestoneName}${project.nextMilestoneDate === undefined ? '' : ` · ${project.nextMilestoneDate}`}`
  const overdue = project.overdueMilestones
  const hasOverdue = overdue !== undefined && overdue > 0
  return <li className={css.cockpitProjectItem}>
    <button type="button" className={css.cockpitProjectRow} data-tone={project.tone}
      aria-label={`查看项目 ${project.name}`} disabled={onOpen === undefined}
      onClick={() => { onOpen?.(project.code) }}>
      <span className={css.cockpitProjectTop}>
        <span className={css.cockpitProjectTitle}>
          <strong>{project.name}</strong>
          <code>{project.code}</code>
        </span>
        <span className={css.cockpitProjectBadges}>
          <span className={css.cockpitRiskTag} data-tone={riskTone(project.riskLevel)}>
            风险 {translated(t, RISK_KEYS, project.riskLevel)}
          </span>
          {showOverdue && <span className={css.cockpitOverdue} data-tone={hasOverdue ? 'danger' : 'muted'}>
            {overdue === undefined ? '逾期 — — —' : hasOverdue ? `逾期 ${overdue} 项` : '无逾期'}
          </span>}
        </span>
      </span>
      <span className={css.cockpitProjectBottom}>
        <span className={css.cockpitProjectMeta}>
          {project.managerName === undefined ? '项目经理 — — —' : `项目经理 ${project.managerName}`}
          {' · '}{translated(t, STAGE_KEYS, project.stage)}{' · '}{translated(t, STATUS_KEYS, project.status)}
        </span>
        <span className={css.cockpitProjectProgress}>
          {progress === undefined
            ? <small>— — —</small>
            : <>
              <span className={css.cockpitProgressTrack}><span style={{ width: `${progress}%` }} /></span>
              <small>{project.progressPercent}%</small>
            </>}
        </span>
      </span>
      {showNext && <span className={css.cockpitProjectNext}>
        <span className={css.cockpitProjectNextLabel}>下一节点</span>
        <span>{nextText ?? '— — —'}</span>
      </span>}
    </button>
  </li>
}

/**
 * 渲染项目推进面板：按风险与逾期优先展示项目行，行点击带入项目进入项目总览。
 * @param props - 本地化函数、驾驶舱视图模型与页签下钻回调。
 * @returns 项目推进面板。
 */
export function ProjectBoard({ t, view, onNavigate }: {
  readonly t: WorkbenchT
  readonly view: PortfolioView
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
}) {
  const projects = view.projects
  const openProject = (code: string): void => {
    onNavigate?.({ tab: 'overview', projectFilter: 'all', projectCode: code })
  }
  const showNext = projects.some(project => project.nextMilestoneName !== undefined)
  const showOverdue = projects.some(project => project.overdueMilestones !== undefined)
  const missing = [
    ...(projects.length > 0 && projects.every(project => project.progressPercent === undefined) ? ['进度'] : []),
    ...(projects.length > 0 && !showNext ? ['下一节点'] : []),
    ...(projects.length > 0 && !showOverdue ? ['逾期里程碑'] : []),
  ]
  return <section className={css.cockpitPanel} aria-label="项目推进">
    <header className={css.cockpitPanelHead}>
      <div>
        <h2 className={css.cockpitPanelTitle}>
          <span className={css.cockpitPanelIcon} aria-hidden><IconFlatListOutlineRegular size={14} /></span>
          项目推进
        </h2>
        {view.projectsAvailable && view.projectTotal > 0 && (
          <span>按风险与逾期优先排列，当前展示 {projects.length} / {view.projectTotal} 个项目</span>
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
      ? <div className={css.cockpitEmpty}>
        <span className={css.cockpitEmptyIcon} aria-hidden><IconFlatListOutlineRegular size={18} /></span>
        <div className={css.cockpitEmptyBody}>
          <MissingValue status="pending" source="项目档案" />
          <p className={css.muted}>当前工作台暂未返回项目列表，暂不能展示项目推进清单。</p>
        </div>
      </div>
      : projects.length === 0
        ? <p className={css.muted}>当前项目列表为空。</p>
        : <>
          {missing.length > 0 && <p className={css.cockpitMissingNote}>
            项目卡暂未提供{missing.join('、')}明细：<MissingValue status="pending" source="项目档案" />
          </p>}
          <ul className={css.cockpitProjects} aria-label="项目推进列表">
            {projects.map(project => <ProjectRow key={project.code} t={t} project={project}
              showNext={showNext} showOverdue={showOverdue}
              onOpen={onNavigate === undefined ? undefined : openProject} />)}
          </ul>
        </>}
  </section>
}

function NodeRow({ node, onOpen }: {
  readonly node: PortfolioNode
  readonly onOpen?: ((code: string) => void) | undefined
}) {
  return <li>
    <button type="button" className={css.cockpitNode} data-tone={node.tone}
      aria-label={`查看项目 ${node.projectName} 的里程碑 ${node.name}`} disabled={onOpen === undefined}
      onClick={() => { onOpen?.(node.code) }}>
      <span className={css.cockpitNodeDate}>{node.planDate ?? '— — —'}</span>
      <span className={css.cockpitNodeBody}>
        <strong>{node.name}</strong>
        <small>{node.projectName} · {node.code}</small>
      </span>
      <span className={css.cockpitNodeArrow} aria-hidden>→</span>
    </button>
  </li>
}

/**
 * 渲染近期关键节点面板：按计划日期升序列出项目卡下一节点，点击进入对应项目里程碑。
 * @param props - 驾驶舱视图模型与页签下钻回调。
 * @returns 近期关键节点面板。
 */
export function NodePanel({ view, onNavigate }: {
  readonly view: PortfolioView
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
}) {
  const openMilestones = (code: string): void => {
    onNavigate?.({ tab: 'overview', projectFilter: 'all', projectCode: code, projectTab: 'milestones' })
  }
  return <section className={css.cockpitPanel} aria-label="近期关键节点">
    <header className={css.cockpitPanelHead}>
      <div>
        <h2 className={css.cockpitPanelTitle}>
          <span className={css.cockpitPanelIcon} aria-hidden><IconAlarmClockOutlineRegular size={14} /></span>
          近期关键节点
        </h2>
        <span>按计划日期由近到远排列项目卡的下一节点</span>
      </div>
      {view.hiddenNodeCount > 0 && onNavigate !== undefined && (
        <button type="button" className={css.attentionLink}
          onClick={() => { onNavigate({ tab: 'overview', projectFilter: 'all', projectTab: 'milestones' }) }}>
          查看全部 {view.nodeTotal} 个节点 →
        </button>
      )}
    </header>
    {view.nodes.length === 0
      ? <div className={css.cockpitEmpty}>
        <span className={css.cockpitEmptyIcon} aria-hidden><IconAlarmClockOutlineRegular size={18} /></span>
        <div className={css.cockpitEmptyBody}>
          <strong>暂无近期节点计划</strong>
          <p className={css.muted}>项目卡暂未提供下一节点计划，暂不能排列近期关键节点。</p>
          <MissingValue status="pending" source="项目档案" />
          {onNavigate !== undefined && <button type="button" className={css.attentionLink}
            onClick={() => { onNavigate({ tab: 'overview', projectFilter: 'all', projectTab: 'milestones' }) }}>
            前往项目总览查看里程碑 →
          </button>}
        </div>
      </div>
      : <ol className={css.cockpitTimeline} aria-label="近期关键节点列表">
        {view.nodes.map(node => <NodeRow key={node.key} node={node}
          onOpen={onNavigate === undefined ? undefined : openMilestones} />)}
      </ol>}
  </section>
}
