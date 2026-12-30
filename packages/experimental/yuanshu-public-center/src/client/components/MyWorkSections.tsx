/**
 * 我的工作区块组件：岗位范围、今日简报、决策队列、工作记录与里程碑。
 *
 * 纯展示组件，只消费视图模型和注入回调；不请求数据。
 */
import type { MyWorkDecisionModel, MyWorkViewModel } from '../my-work-viewmodel.ts'
import type { MyWorkReportModel } from '../my-work-report-viewmodel.ts'
import { SectionCard, SectionNotice } from './Primitives.tsx'
import css from '../public-center.module.css'

function EmptyText({ text }: { readonly text: string }) {
  return <p className={css.myWorkEmpty}>{text}</p>
}

/**
 * 渲染岗位与范围区块。
 * @param props - 岗位档案展示模型。
 * @returns 岗位与范围区块。
 */
export function ProfileSection({ model }: { readonly model: MyWorkViewModel['header'] }) {
  return (
    <SectionCard title="岗位与范围">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="岗位与范围" />
        : (
          <div className={css.stackTight}>
            {model.roles.length === 0
              ? <EmptyText text="暂无生效岗位信息" />
              : (
                <div className={css.roleChips} aria-label="生效岗位与数据范围">
                  {model.roles.map(role => (
                    <div key={role.id} className={css.roleChip}>
                      <strong className={css.roleName}>{role.name}</strong>
                      <span className={css.roleScope}>{role.scope}</span>
                    </div>
                  ))}
                </div>
              )}
            <dl className={css.profileFacts}>
              <div><dt>默认工作台</dt><dd>{model.workbench ?? '— — —'}</dd></div>
              <div><dt>租户</dt><dd>{model.tenant ?? '— — —'}</dd></div>
              <div><dt>可访问能力</dt><dd>{model.capabilityItems.length === 0 ? '— — —' : `${model.capabilityItems.length} 项`}</dd></div>
            </dl>
            {model.capabilityItems.length > 0 && (
              <details className={css.capabilityDetails}>
                <summary className={css.capabilitySummary}>查看可访问能力</summary>
                <ul className={css.permissionList} aria-label="可访问能力列表">
                  {model.capabilityItems.map(item => <li key={item} className={css.permissionTag}>{item}</li>)}
                </ul>
              </details>
            )}
          </div>
        )}
    </SectionCard>
  )
}

/**
 * 渲染每日简报区块。
 * @param props - 每日简报展示模型。
 * @returns 每日简报区块。
 */
export function BriefingSection({ model }: { readonly model: MyWorkViewModel['briefing'] }) {
  const empty = model.kpis.length === 0 && model.today.length === 0 && model.exceptions.length === 0
  return (
    <SectionCard title="今日简报">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="今日简报" />
        : empty
          ? <EmptyText text="今日暂无简报事项" />
          : (
            <div className={css.stackTight}>
              {model.kpis.length > 0 && (
                <div className={css.briefingMetricGrid}>
                  {model.kpis.map(kpi => (
                    <div key={kpi.label} className={css.briefingMetric}>
                      <span>{kpi.label}</span><strong>{kpi.value}</strong>
                    </div>
                  ))}
                </div>
              )}
              {model.today.length > 0 && (
                <div className={css.briefingGroup}>
                  <span className={css.briefingGroupTitle}>今日事项</span>
                  <ul className={css.myWorkRowList}>
                    {model.today.map(row => (
                      <li key={row.id} className={css.myWorkRow}>
                        <strong className={css.myWorkRowTitle}>{row.title}</strong>
                        {row.detail !== '' && <span className={css.myWorkRowDetail}>{row.detail}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {model.exceptions.length > 0 && (
                <div className={css.briefingGroup}>
                  <span className={css.briefingGroupTitle}>异常关注</span>
                  <ul className={css.myWorkRowList}>
                    {model.exceptions.map(row => (
                      <li key={row.id} className={css.myWorkRow} data-tone="warn">
                        <strong className={css.myWorkRowTitle}>{row.title}</strong>
                        {row.detail !== '' && <span className={css.myWorkRowDetail}>{row.detail}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
    </SectionCard>
  )
}

/** 渲染单条决策事项。 */
function DecisionRow({ item }: { readonly item: MyWorkDecisionModel }) {
  const meta = [item.domain, item.deadline === undefined ? undefined : `截止 ${item.deadline}`, item.recordCode]
    .filter((part): part is string => part !== undefined && part !== '')
  return (
    <li className={css.decisionItem}>
      <div className={css.decisionHead}>
        <strong className={css.decisionTitle}>{item.title}</strong>
        {item.severity !== undefined && <span className={css.myWorkTag} data-tone="warn">{item.severity}</span>}
      </div>
      {meta.length > 0 && <span className={css.decisionMeta}>{meta.join(' · ')}</span>}
      {item.recommendation !== undefined && <p className={css.decisionRecommendation}>{item.recommendation}</p>}
      {item.evidence !== undefined && <p className={css.decisionEvidence}>依据：{item.evidence}</p>}
    </li>
  )
}

/**
 * 渲染待我决策区块。
 * @param props - 决策队列展示模型。
 * @returns 待我决策区块。
 */
export function DecisionSection({ model }: { readonly model: MyWorkViewModel['decisions'] }) {
  return (
    <SectionCard title="待我决策">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="待我决策" />
        : model.items.length === 0
          ? <EmptyText text="当前没有待决策事项" />
          : (
            <ul className={css.decisionList} aria-label="待决策事项列表">
              {model.items.slice(0, 6).map(item => <DecisionRow key={item.id} item={item} />)}
            </ul>
          )}
    </SectionCard>
  )
}

/** 渲染我的日报或我的周报卡片。 */
function ReportCard({ model }: { readonly model: MyWorkReportModel }) {
  return (
    <article className={css.reportCard} aria-label={model.title}>
      <header className={css.reportHead}>
        <h3 className={css.reportTitle}>{model.title}</h3>
        {model.status !== undefined && (
          <span className={css.reportStatus} data-status={model.statusTone}>{model.status}</span>
        )}
      </header>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what={model.title} />
        : (
          <>
            <div className={css.reportMeta}>
              <span className={css.reportPeriod}>{model.period}</span>
              {model.submittedAt !== undefined && <span className={css.reportTime}>提交于 {model.submittedAt}</span>}
              {model.meta !== undefined && <span className={css.reportTime}>{model.meta}</span>}
            </div>
            {model.emptyText !== undefined
              ? <EmptyText text={model.emptyText} />
              : (
                <div className={css.reportSections}>
                  {model.sections.map(section => (
                    <div key={section.label} className={css.reportSection}>
                      <span className={css.reportSectionLabel}>{section.label}</span>
                      <p className={css.reportSectionText}>{section.text}</p>
                    </div>
                  ))}
                </div>
              )}
          </>
        )}
    </article>
  )
}

/**
 * 渲染工作记录区块。
 * @param props - 我的工作视图模型。
 * @returns 工作记录区块。
 */
export function ReportsSection({ model }: { readonly model: MyWorkViewModel }) {
  return (
    <SectionCard title="工作记录">
      <div className={css.myWorkReports}>
        <ReportCard model={model.dailyReport} />
        <ReportCard model={model.weeklyReport} />
      </div>
    </SectionCard>
  )
}

/**
 * 渲染近期里程碑区块。
 * @param props - 里程碑展示模型。
 * @returns 近期里程碑区块。
 */
export function MilestonesSection({ model }: { readonly model: MyWorkViewModel['milestones'] }) {
  return (
    <SectionCard title="近期里程碑">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="近期里程碑" />
        : model.rows.length === 0
          ? <EmptyText text="当前没有近期里程碑" />
          : (
            <ul className={css.myWorkRowList} aria-label="近期里程碑列表">
              {model.rows.slice(0, 6).map(row => (
                <li key={row.id} className={css.myWorkRow}>
                  <strong className={css.myWorkRowTitle}>{row.title}</strong>
                  {row.detail !== '' && <span className={css.myWorkRowDetail}>{row.detail}</span>}
                </li>
              ))}
            </ul>
          )}
    </SectionCard>
  )
}
