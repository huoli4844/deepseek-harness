/** 项目分析视图：只展示宿主聚合指标与项目卡真实字段，缺失指标保持占位，不推算跨项目经营指标。 */
import { useMemo } from 'react'
import type { ProjectHome } from './project-home-model.ts'
import { ANALYSIS_SOURCE, analysisAssistantContext, projectAnalysisAttention, projectAnalysisMetrics } from './project-workbench-viewmodel.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import { ProjectAssistant } from './ProjectAssistant.tsx'
import css from './project-workbench.module.css'

const PROGRESS_PROMPTS = ['解读当前项目分析指标', '列出需要关注的项目风险'] as const

/**
 * 渲染项目分析子页签：指标卡、关注事项与项目进度一览。
 * @param props - 工作台首页数据与工作台助手回调。
 * @returns 项目分析子页签内容。
 */
export function ProjectAnalysisView({ home, onAskAssistant }: {
  readonly home: ProjectHome
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const metrics = useMemo(() => projectAnalysisMetrics(home.metrics), [home.metrics])
  const attention = useMemo(() => projectAnalysisAttention(home.metrics), [home.metrics])
  const context = useMemo(() => analysisAssistantContext(home.metrics), [home.metrics])
  const projects = home.projects
  return <div className={css.scroll}>
    <section className={css.section} aria-label="项目分析指标">
      <h3>项目指标</h3>
      <div className={css.metricsGrid}>
        {metrics.map(item => <div key={item.key} className={css.metricCard}>
          <span>{item.label}</span>
          {item.value === undefined
            ? <MissingValue status={item.status} source={item.source} />
            : <strong>{item.value}</strong>}
          {item.value !== undefined && item.hint !== undefined && <small>{item.hint}</small>}
        </div>)}
      </div>
    </section>
    <section className={css.section} aria-label="项目分析关注事项">
      <h3>关注事项</h3>
      <ul className={css.attentionList}>
        {attention.map(item => <li key={item.key} className={css.attentionRow}>
          <div>
            <strong>{item.label}</strong>
            {item.hint !== undefined && <p>{item.hint}</p>}
          </div>
          <div className={css.attentionValue}>
            {item.value === undefined
              ? <MissingValue status={item.status} source={item.source} />
              : <b>{item.value}</b>}
          </div>
        </li>)}
      </ul>
    </section>
    <section className={css.section} aria-label="项目进度一览">
      <h3>项目进度一览</h3>
      {projects === undefined
        ? <div className={css.missingBlock}>
          <MissingValue status="ready" source={ANALYSIS_SOURCE} />
          <p className={css.muted}>当前未返回项目列表，暂不能展示项目进度。</p>
        </div>
        : projects.length === 0
          ? <p className={css.muted}>当前项目列表为空。</p>
          : <ul className={css.progressList}>
            {projects.map(card => <li key={card.code} className={css.progressItem}>
              <div>
                <strong>{card.code} · {card.name}</strong>
                <small>下一节点：{card.nextMilestone === undefined
                  ? <MissingValue status="pending" source="项目数据" />
                  : `${card.nextMilestone.name}${card.nextMilestone.planDate === undefined ? '' : ` · ${card.nextMilestone.planDate}`}`}</small>
              </div>
              <div className={css.attentionValue}>
                {card.progressPercent === undefined
                  ? <MissingValue status="pending" source="项目数据" />
                  : <b>{card.progressPercent}%</b>}
                <small>逾期节点：{card.overdueMilestones === undefined
                  ? <MissingValue status="pending" source="项目数据" />
                  : card.overdueMilestones}</small>
              </div>
            </li>)}
          </ul>}
    </section>
    <ProjectAssistant title="项目分析" prompts={PROGRESS_PROMPTS} context={context} onAskAssistant={onAskAssistant} />
  </div>
}
