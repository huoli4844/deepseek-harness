/** 我的工作总览头部：今日问候、岗位范围与来自真实投影的统计卡片。 */
import type { ReactNode } from 'react'
import {
  IconListPenOutlineRegular,
  IconPlanOutlineRegular,
  IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { MyWorkViewModel } from '../my-work-viewmodel.ts'
import css from '../public-center.module.css'

interface OverviewKpi {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly hint: string
  readonly tone: 'accent' | 'warn' | 'info' | 'success'
  readonly icon: ReactNode
}

const PLACEHOLDER = '— — —'

function kpiTiles(model: MyWorkViewModel): readonly OverviewKpi[] {
  const decisionsReady = model.decisions.state === 'ready'
  const homeReady = model.home.state === 'ready'
  const projectsReady = model.projectTotal.state === 'ready' && model.projectTotal.total !== undefined
  return [
    {
      key: 'decisions', label: '待我决策',
      value: decisionsReady ? String(model.decisions.total) : PLACEHOLDER,
      hint: decisionsReady && model.decisions.total === 0 ? '暂无待决策事项' : '当前岗位决策队列',
      tone: 'warn', icon: <IconWarningTriangleOutlineRegular size={18} aria-hidden />,
    },
    {
      key: 'tasks', label: '我的任务',
      value: homeReady && model.home.tasks !== undefined ? String(model.home.tasks) : PLACEHOLDER,
      hint: model.home.overdueTasks !== undefined ? `其中逾期 ${model.home.overdueTasks} 项` : '当前岗位待办任务',
      tone: 'info', icon: <IconListPenOutlineRegular size={18} aria-hidden />,
    },
    {
      key: 'risks', label: '风险事项',
      value: homeReady && model.home.risks !== undefined ? String(model.home.risks) : PLACEHOLDER,
      hint: model.home.highRisks !== undefined ? `其中高风险 ${model.home.highRisks} 项` : '当前岗位开放风险',
      tone: 'warn', icon: <IconWarningTriangleOutlineRegular size={18} aria-hidden />,
    },
    {
      key: 'projects', label: '我的项目',
      value: projectsReady ? String(model.projectTotal.total) : PLACEHOLDER,
      hint: '当前可访问项目总数',
      tone: 'success', icon: <IconPlanOutlineRegular size={18} aria-hidden />,
    },
  ]
}

/**
 * 渲染我的工作总览头部与统计卡片。
 * @param props - 我的工作视图模型。
 * @returns 个人工作总览头部元素。
 */
export function MyWorkOverview({ model }: { readonly model: MyWorkViewModel }) {
  const roles = model.header.roles
  const scope = roles.map(role => role.scope).filter((value, index, list) => list.indexOf(value) === index).join('；')
  const title = model.briefing.greeting ?? '今日工作概览'
  const eyebrow = model.header.workbench === undefined ? '公共中心 · 我的工作' : `${model.header.workbench} · 我的工作`
  return (
    <section className={css.myWorkHero} aria-label="个人工作总览">
      <div className={css.myWorkHeroText}>
        <span className={css.myWorkHeroEyebrow}>{eyebrow}</span>
        <h2 className={css.myWorkHeroTitle}>{title}</h2>
        <div className={css.myWorkIdentity}>
          {model.header.tenant !== undefined && <span className={css.myWorkIdentityItem}>{model.header.tenant}</span>}
          {roles.map(role => <span key={role.id} className={css.myWorkRoleBadge}>{role.name}</span>)}
          {roles.length === 0 && <span className={css.myWorkIdentityItem}>岗位范围待确认</span>}
        </div>
        <p className={css.myWorkHeroNote}>{scope === '' ? '未读取到岗位数据范围，当前仅展示已授权数据' : `数据范围：${scope}`}</p>
      </div>
      <div className={css.myWorkKpis} aria-label="工作概览统计">
        {kpiTiles(model).map(kpi => (
          <article key={kpi.key} className={css.myWorkKpi} data-tone={kpi.tone}>
            <span className={css.myWorkKpiIcon} aria-hidden>{kpi.icon}</span>
            <div className={css.myWorkKpiBody}>
              <span>{kpi.label}</span>
              <strong>{kpi.value}</strong>
              <small>{kpi.hint}</small>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
