/**
 * 我的工作台展示组件：经营决策总览、每日简报指标、决策队列与岗位范围。
 *
 * 纯展示组件，所有数据来自视图模型；缺失字段显示占位符与来源说明。
 */
import type { ReactNode } from 'react'
import {
  IconClockOutlineRegular,
  IconGaugeOutlineRegular,
  IconListPenOutlineRegular,
  IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ExecutiveTabId } from '../model.ts'
import type { HomeMineModel } from '../view-model.ts'
import { DecisionQueue } from './DecisionQueue.tsx'
import { FieldCard, SectionCard, SectionNotice } from './Primitives.tsx'
import css from '../executive.module.css'

/** 我的工作台组件属性。 */
export interface MineViewProps {
  readonly model: HomeMineModel
  readonly onDecisionQueryChange: (query: string) => void
  readonly onSelectDecision: (id: string) => void
  readonly onOpenTab?: ((tab: ExecutiveTabId) => void) | undefined
}

const BRIEFING_ICONS: readonly ReactNode[] = [
  <IconClockOutlineRegular key="clock" size={18} aria-hidden />,
  <IconWarningTriangleOutlineRegular key="warn" size={18} aria-hidden />,
  <IconGaugeOutlineRegular key="gauge" size={18} aria-hidden />,
  <IconListPenOutlineRegular key="list" size={18} aria-hidden />,
]

/** 渲染岗位与范围区块。 */
function ProfileSection({ model }: { readonly model: HomeMineModel['profile'] }) {
  return (
    <SectionCard title="岗位与范围" note="来源：岗位档案（按当前员工授权范围展示，不将局部范围标记为全公司）。">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="岗位与范围" />
        : (
          <div className={css.profileLayout}>
            {model.roles.length === 0
              ? <FieldCard label="生效岗位" field={model.rolesPlaceholder} />
              : (
                <ul className={css.roleList} aria-label="生效岗位与数据范围">
                  {model.roles.map(role => (
                    <li key={role.id} className={css.roleItem}>
                      <strong className={css.roleName}>{role.name}</strong>
                      <span className={css.roleScope}>{role.scope}</span>
                      <small className={css.source}>来源：{role.source}</small>
                    </li>
                  ))}
                </ul>
              )}
            <div className={css.metricGrid}>
              <FieldCard label="默认工作台" field={model.workbench} />
              <FieldCard label="租户" field={model.tenant} />
              <FieldCard label="可访问能力" field={model.capabilities} />
            </div>
          </div>
        )}
    </SectionCard>
  )
}

/** 渲染每日简报区块。 */
function BriefingSection({ model }: { readonly model: HomeMineModel['briefing'] }) {
  return (
    <SectionCard title="每日简报" note="来源：岗位简报；仅展示宿主投影返回的指标行，未返回字段不臆造。">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="每日简报" />
        : model.rows.length === 0
          ? <FieldCard label="简报指标" field={model.placeholder} />
          : (
            <div className={css.briefingGrid}>
              {model.rows.map((row, index) => (
                <article key={row.id} className={css.briefingTile} data-tone={index === 0 ? 'accent' : 'neutral'}>
                  <span className={css.briefingIcon} aria-hidden>
                    {BRIEFING_ICONS[index % BRIEFING_ICONS.length]}
                  </span>
                  <div className={css.briefingBody}>
                    <span className={css.metricLabel}>{row.title}</span>
                    <strong className={css.briefingValue}>{row.detail}</strong>
                    <small className={css.source}>来源：岗位简报</small>
                  </div>
                </article>
              ))}
            </div>
          )}
    </SectionCard>
  )
}

/**
 * 渲染我的工作台。
 * @param props - 我的工作台展示模型与决策队列回调。
 * @returns 我的工作台元素。
 */
export function MineView({ model, onDecisionQueryChange, onSelectDecision, onOpenTab }: MineViewProps) {
  return (
    <div className={css.execDashboard}>
      <section className={css.execHero} aria-label="经营决策总览">
        <div className={css.execHeroText}>
          <span className={css.execHeroEyebrow}>经营工作台 · 今日概览</span>
          <h2 className={css.execHeroTitle}>经营决策总览</h2>
        </div>
        <div className={css.execHeroSide}>
          {model.decisions.state === 'ready' && (
            <div className={css.execHeroStat}>
              <span>待决策事项</span>
              <strong>{model.decisions.total}</strong>
              <small>当前筛选显示 {model.decisions.filtered} 项</small>
            </div>
          )}
          {onOpenTab !== undefined && (
            <div className={css.execHeroActions} role="group" aria-label="经营快捷入口">
              <button type="button" className={css.execQuickLink} onClick={() => { onOpenTab('overview') }}>经营总览</button>
              <button type="button" className={css.execQuickLink} onClick={() => { onOpenTab('risks') }}>风险与协同</button>
              <button type="button" className={css.execQuickLink} onClick={() => { onOpenTab('reports') }}>经营报告</button>
            </div>
          )}
        </div>
      </section>
      <BriefingSection model={model.briefing} />
      <SectionCard title="决策队列" note="来源：岗位决策队列；支持按标题或摘要筛选并查看详情。">
        <DecisionQueue
          model={model.decisions}
          onQueryChange={onDecisionQueryChange}
          onSelect={onSelectDecision}
        />
      </SectionCard>
      <ProfileSection model={model.profile} />
    </div>
  )
}
