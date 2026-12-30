/** 我的工作总览头部：个人工作概览与来自真实投影的统计卡片。 */
import type { ReactNode } from 'react'
import {
  IconCheckCircleOutlineRegular,
  IconLayersOutlineRegular,
  IconListPenOutlineRegular,
  IconPlanOutlineRegular,
  IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { MyWorkItemFilter, MyWorkViewModel } from '../my-work-viewmodel.ts'
import css from '../public-center.module.css'

interface OverviewKpi {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly hint: string
  readonly tone: 'accent' | 'warn' | 'info' | 'success'
  readonly icon: ReactNode
  readonly filter?: MyWorkItemFilter
}

const PLACEHOLDER = '— — —'

function kpiTiles(model: MyWorkViewModel): readonly OverviewKpi[] {
  const itemsReady = model.items.state === 'ready'
  const decisionsReady = model.decisions.state === 'ready'
  const workflowsReady = model.workflows.state === 'ready'
  const projectsReady = model.projectTotal.state === 'ready' && model.projectTotal.total !== undefined
  const milestonesReady = model.milestones.state === 'ready'
  return [
    {
      key: 'items', label: '工作事项', filter: 'all',
      value: itemsReady ? String(model.items.total) : PLACEHOLDER,
      hint: itemsReady ? `风险 ${model.items.riskCount} · 任务 ${model.items.taskCount}` : '来源：工作台风险与任务投影',
      tone: 'accent', icon: <IconListPenOutlineRegular size={18} aria-hidden />,
    },
    {
      key: 'decisions', label: '待我决策',
      value: decisionsReady ? String(model.decisions.rows.length) : PLACEHOLDER,
      hint: decisionsReady ? '岗位决策队列' : '来源：岗位决策队列',
      tone: 'warn', icon: <IconWarningTriangleOutlineRegular size={18} aria-hidden />,
    },
    {
      key: 'workflows', label: '岗位工作方法',
      value: workflowsReady ? String(model.workflows.rows.length) : PLACEHOLDER,
      hint: workflowsReady ? '来自岗位工作投影' : '来源：岗位工作投影',
      tone: 'info', icon: <IconLayersOutlineRegular size={18} aria-hidden />,
    },
    {
      key: 'projects', label: '我的项目',
      value: projectsReady ? String(model.projectTotal.total) : PLACEHOLDER,
      hint: projectsReady ? '当前可访问项目总数' : '来源：项目运营接口',
      tone: 'success', icon: <IconPlanOutlineRegular size={18} aria-hidden />,
    },
    {
      key: 'milestones', label: '近期里程碑',
      value: milestonesReady ? String(model.milestones.rows.length) : PLACEHOLDER,
      hint: milestonesReady ? '来自工作台里程碑日历' : '来源：工作台里程碑日历',
      tone: 'success', icon: <IconCheckCircleOutlineRegular size={18} aria-hidden />,
    },
  ]
}

/**
 * 渲染我的工作总览头部与可跳转的统计卡片。
 * @param props - 我的工作视图模型与事项筛选跳转回调。
 * @returns 个人工作总览头部元素。
 */
export function MyWorkOverview({ model, onOpenItems }: {
  readonly model: MyWorkViewModel
  readonly onOpenItems?: ((filter: MyWorkItemFilter) => void) | undefined
}) {
  return (
    <section className={css.myWorkHero} aria-label="个人工作总览">
      <div className={css.myWorkHeroText}>
        <span className={css.myWorkHeroEyebrow}>公共中心 · 我的工作</span>
        <h2 className={css.myWorkHeroTitle}>个人工作总览</h2>
      </div>
      <div className={css.myWorkKpis} aria-label="工作概览统计">
        {kpiTiles(model).map((kpi) => {
          const content = <>
            <span className={css.myWorkKpiIcon} aria-hidden>{kpi.icon}</span>
            <div className={css.myWorkKpiBody}>
              <span>{kpi.label}</span>
              <strong>{kpi.value}</strong>
              <small>{kpi.hint}</small>
            </div>
          </>
          const filter = kpi.filter
          if (filter === undefined || onOpenItems === undefined) {
            return <article key={kpi.key} className={css.myWorkKpi} data-tone={kpi.tone}>{content}</article>
          }
          return (
            <button key={kpi.key} type="button" className={css.myWorkKpi} data-tone={kpi.tone}
              aria-label={`查看${kpi.label}（${kpi.value}）`} onClick={() => { onOpenItems(filter) }}>
              {content}
            </button>
          )
        })}
      </div>
    </section>
  )
}
