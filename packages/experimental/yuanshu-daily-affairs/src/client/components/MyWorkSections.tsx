/**
 * 我的工作区块组件：今日简报、决策队列、工作记录与里程碑。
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
 * 渲染每日简报区块；过滤掉与待决策区块重复的指标。
 * @param props - 每日简报展示模型。
 * @returns 每日简报区块。
 */
export function BriefingSection({ model }: { readonly model: MyWorkViewModel['briefing'] }) {
  const kpis = model.kpis.filter(kpi => kpi.label !== '待我决策')
  const empty = kpis.length === 0 && model.today.length === 0 && model.exceptions.length === 0
  return (
    <SectionCard title="今日简报">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="今日简报" />
        : empty
          ? <EmptyText text="今日暂无简报事项" />
          : (
            <div className={css.stackTight}>
              {kpis.length > 0 && (
                <div className={css.briefingMetricGrid}>
                  {kpis.map(kpi => (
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
    </li>
  )
}

/**
 * 渲染待我决策区块。
 * @param props - 决策队列展示模型。
 * @returns 待我决策区块。
 */
export function DecisionSection({ model, onOpenMore }: {
  readonly model: MyWorkViewModel['decisions']
  readonly onOpenMore?: (() => void) | undefined
}) {
  const visible = model.items.slice(0, 3)
  return (
    <SectionCard title="待我决策">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="待我决策" />
        : model.items.length === 0
          ? <EmptyText text="当前没有待决策事项" />
          : (
            <>
              <ul className={css.decisionList} aria-label="待决策事项列表">
                {visible.map(item => <DecisionRow key={item.id} item={item} />)}
              </ul>
              {(model.items.length > visible.length || onOpenMore !== undefined) && (
                <div className={css.sectionActions}>
                  {model.items.length > visible.length && (
                    <span className={css.myWorkEmpty}>其余 {model.items.length - visible.length} 项待决策事项</span>
                  )}
                  {onOpenMore !== undefined && (
                    <button type="button" className={css.actionButton} onClick={onOpenMore}>前往经营工作台</button>
                  )}
                </div>
              )}
            </>
          )}
    </SectionCard>
  )
}

/** 渲染我的日报或我的周报卡片。 */
function ReportCard({ model }: { readonly model: MyWorkReportModel }) {
  const firstSection = model.sections.find(section => section.text.trim() !== '')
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
              : firstSection === undefined
                ? <EmptyText text="暂无正文内容" />
                : (
                  <p className={css.reportExcerpt}>
                    <span>{firstSection.label}：</span>{firstSection.text}
                  </p>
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
