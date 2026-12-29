/** 项目分析视图：展示项目统计指标、关注事项与项目进度，缺失指标保持占位并支持下钻项目列表。 */
import { useMemo } from 'react'
import type { ProjectHome } from './project-home-model.ts'
import type { ProjectNavigationTarget } from './project-navigation.ts'
import { attentionNavigation, metricNavigation, nextNodeNavigation, prioritizeProjects } from './project-navigation.ts'
import { ANALYSIS_SOURCE, analysisAssistantContext, projectAnalysisAttention, projectAnalysisMetrics } from './project-workbench-viewmodel.ts'
import { effectiveProjectMetrics } from './project-metrics.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import { ProjectAssistant } from './ProjectAssistant.tsx'
import css from './project-workbench.module.css'

const PROGRESS_PROMPTS = ['解读当前项目分析指标', '列出需要关注的项目风险'] as const

/** 项目分析进度一览默认展示项目数，超出部分通过项目总览查看全部。 */
const ANALYSIS_PROGRESS_LIMIT = 6

/**
 * 渲染项目分析子页签：指标卡、关注事项与项目进度一览。
 * @param props - 工作台首页数据、工作台助手回调与页签下钻回调。
 * @returns 项目分析子页签内容。
 */
export function ProjectAnalysisView({ home, onAskAssistant, onNavigate }: {
  readonly home: ProjectHome
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
}) {
  const metrics = useMemo(() => projectAnalysisMetrics(home.metrics, home.projects), [home.metrics, home.projects])
  const attention = useMemo(() => projectAnalysisAttention(home.metrics, home.projects), [home.metrics, home.projects])
  const context = useMemo(() => analysisAssistantContext(home.metrics, home.projects), [home.metrics, home.projects])
  const projects = home.projects
  const orderedProjects = useMemo(() => prioritizeProjects(projects ?? []), [projects])
  const visibleProjects = orderedProjects.slice(0, ANALYSIS_PROGRESS_LIMIT)
  const hiddenProjectCount = Math.max(0, orderedProjects.length - visibleProjects.length)
  const hasAnyNextNode = orderedProjects.some(card => card.nextMilestone !== undefined)
  const hasAnyOverdue = orderedProjects.some(card => card.overdueMilestones !== undefined)
  const missingNodeLabels = [
    ...(hasAnyNextNode ? [] : ['下一节点']),
    ...(hasAnyOverdue ? [] : ['逾期节点']),
  ]
  const effectiveMetrics = useMemo(() => effectiveProjectMetrics(home.metrics, home.projects), [home.metrics, home.projects])
  const attentionTarget = (key: string): ProjectNavigationTarget | undefined => key === 'nextNode'
    ? nextNodeNavigation(effectiveMetrics?.nextNode?.project, home.projects ?? [])
    : attentionNavigation(key)
  return <div className={css.scroll}>
    <section className={css.section} aria-label="项目分析指标">
      <h3>项目指标</h3>
      <div className={css.metricsGrid}>
        {metrics.map((item) => {
          const target = metricNavigation(item.key)
          const content = <>
            <span>{item.label}</span>
            {item.value === undefined
              ? <MissingValue status={item.status} source={item.source} />
              : <strong>{item.value}</strong>}
            {item.value !== undefined && item.hint !== undefined && <small>{item.hint}</small>}
          </>
          return target !== undefined && onNavigate !== undefined
            ? <button type="button" key={item.key} className={`${css.metricCard} ${css.metricCardButton}`}
              title={`查看${item.label}对应项目`} onClick={() => { onNavigate(target) }}>{content}</button>
            : <div key={item.key} className={css.metricCard}>{content}</div>
        })}
      </div>
    </section>
    <section className={css.section} aria-label="项目分析关注事项">
      <h3>关注事项</h3>
      <ul className={css.attentionList}>
        {attention.map((item) => {
          const target = attentionTarget(item.key)
          return <li key={item.key} className={css.attentionRow}>
            <div>
              <strong>{item.label}</strong>
              {item.hint !== undefined && <p>{item.hint}</p>}
            </div>
            <div className={css.attentionValue}>
              {item.value === undefined
                ? <MissingValue status={item.status} source={item.source} />
                : <b>{item.value}</b>}
              {target !== undefined && onNavigate !== undefined && <button type="button" className={css.attentionLink}
                aria-label={`查看${item.label}`} onClick={() => { onNavigate(target) }}>查看项目 →</button>}
            </div>
          </li>
        })}
      </ul>
    </section>
    <section className={css.section} aria-label="项目进度一览">
      <h3>项目进度一览</h3>
      {projects !== undefined && projects.length > 0 && (
        <p className={css.muted}>
          按风险与逾期优先排列，共 {projects.length} 个项目
          {hiddenProjectCount > 0 ? `，当前展示前 ${visibleProjects.length} 个` : ''}
        </p>
      )}
      {projects === undefined
        ? <div className={css.missingBlock}>
          <MissingValue status="pending" source={ANALYSIS_SOURCE} />
          <p className={css.muted}>当前工作台暂未返回项目列表，暂不能展示项目进度。</p>
        </div>
        : projects.length === 0
          ? <p className={css.muted}>当前项目列表为空。</p>
          : <>
            {orderedProjects.length > 0 && missingNodeLabels.length > 0 && (
              <p className={css.muted}>
                项目卡暂未提供{missingNodeLabels.join('与')}明细：<MissingValue status="pending" source="项目档案" />
              </p>
            )}
            <ul className={css.progressList}>
              {visibleProjects.map(card => <li key={card.code} className={css.progressItem}>
                <div>
                  <strong>{card.code} · {card.name}</strong>
                  {hasAnyNextNode && <small>下一节点：{card.nextMilestone === undefined
                    ? <MissingValue status="pending" source="项目档案" />
                    : `${card.nextMilestone.name}${card.nextMilestone.planDate === undefined ? '' : ` · ${card.nextMilestone.planDate}`}`}</small>}
                </div>
                <div className={css.attentionValue}>
                  {card.progressPercent === undefined
                    ? <MissingValue status="pending" source="项目档案" />
                    : <b>{card.progressPercent}%</b>}
                  {hasAnyOverdue && <small>逾期节点：{card.overdueMilestones === undefined
                    ? <MissingValue status="pending" source="项目档案" />
                    : card.overdueMilestones}</small>}
                  {onNavigate !== undefined && <button type="button" className={css.attentionLink}
                    aria-label={`查看项目 ${card.name}`}
                    onClick={() => { onNavigate({ tab: 'overview', projectFilter: 'all', projectCode: card.code }) }}>
                    查看项目 →
                  </button>}
                </div>
              </li>)}
            </ul>
            {hiddenProjectCount > 0 && onNavigate !== undefined && (
              <button type="button" className={css.portfolioAction}
                onClick={() => { onNavigate({ tab: 'overview', projectFilter: 'all' }) }}>
                查看全部 {projects.length} 个项目 →
              </button>
            )}
          </>}
    </section>
    <ProjectAssistant title="项目分析" prompts={PROGRESS_PROMPTS} context={context} onAskAssistant={onAskAssistant} />
  </div>
}
