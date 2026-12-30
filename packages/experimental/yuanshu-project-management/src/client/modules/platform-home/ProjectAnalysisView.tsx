/** 项目分析视图：按项目与进度、风险与逾期、资金与成本分组展示指标；项目清单与关注项不在本页重复。 */
import { useMemo } from 'react'
import type { ProjectHome } from './project-home-model.ts'
import type { ProjectNavigationTarget } from './project-navigation.ts'
import { metricNavigation } from './project-navigation.ts'
import { analysisAssistantContext, projectAnalysisBoundaries, projectAnalysisMetrics } from './project-workbench-viewmodel.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import { ProjectAssistant } from './ProjectAssistant.tsx'
import css from './project-workbench.module.css'

const PROGRESS_PROMPTS = ['解读当前项目分析指标', '列出需要关注的项目风险'] as const

const METRIC_GROUPS = [
  { id: 'progress', title: '项目与进度', keys: ['total', 'active', 'completed', 'avgProgress', 'milestones'] },
  { id: 'risk', title: '风险与逾期', keys: ['riskHigh', 'riskMedium', 'overdueMilestones', 'overdueProjects'] },
  { id: 'finance', title: '资金与成本', keys: ['contractTotal', 'budgetTotal', 'actualTotal', 'laborHours', 'laborCost'] },
] as const

/**
 * 渲染项目分析子页签：分组指标卡、暂未开放指标说明与项目助手。
 * @param props - 工作台首页数据、工作台助手回调与页签下钻回调。
 * @returns 项目分析子页签内容。
 */
export function ProjectAnalysisView({ home, onAskAssistant, onNavigate }: {
  readonly home: ProjectHome
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
}) {
  const metrics = useMemo(() => projectAnalysisMetrics(home.metrics, home.projects), [home.metrics, home.projects])
  const boundaries = useMemo(() => projectAnalysisBoundaries(), [])
  const context = useMemo(() => analysisAssistantContext(home.metrics, home.projects), [home.metrics, home.projects])
  return <div className={css.scroll}>
    {METRIC_GROUPS.map((group) => {
      const keys: readonly string[] = group.keys
      const items = metrics.filter(item => keys.includes(item.key))
      return <section key={group.id} className={css.section} aria-label={`项目分析指标 · ${group.title}`}>
        <h3>{group.title}</h3>
        <div className={css.metricsGrid}>
          {items.map((item) => {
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
    })}
    <section className={css.section} aria-label="暂未开放指标">
      <h3>暂未开放指标</h3>
      <ul className={css.attentionList}>
        {boundaries.map(item => <li key={item.key} className={css.attentionRow}>
          <div>
            <strong>{item.label}</strong>
            {item.hint !== undefined && <p>{item.hint}</p>}
          </div>
          <div className={css.attentionValue}>
            <MissingValue status={item.status} source={item.source} />
          </div>
        </li>)}
      </ul>
    </section>
    <ProjectAssistant title="项目分析" prompts={PROGRESS_PROMPTS} context={context} onAskAssistant={onAskAssistant} />
  </div>
}
