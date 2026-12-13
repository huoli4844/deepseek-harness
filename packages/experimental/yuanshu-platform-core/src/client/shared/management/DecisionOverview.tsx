/** 管理指标及行动清单展示；不请求数据、不生成业务结论。 */
import type { DecisionIssue, DecisionMetric } from './model.ts'
import css from './management.module.css'

/** 以事实、影响与建议承接管理者的判断。 */
export function DecisionOverview({ metrics, issues, showMetricHints = true }: {
  readonly showMetricHints?: boolean
  readonly metrics: readonly DecisionMetric[]
  readonly issues: readonly DecisionIssue[]
}) {
  return <><div className={css.metrics}>{metrics.map(item => <div className={css.metric} key={item.label}>
    <span>{item.label}</span><strong>{item.value}</strong>{showMetricHints && <small>{item.hint}</small>}
  </div>)}</div><section className={css.section} aria-label="管理关注与行动">
    <header><h2>管理关注与行动</h2><span>建议由负责人核实后处理</span></header>
    <div className={css.issues}>{issues.map(item => <article key={item.key} data-tone={item.tone}>
      <strong>{item.title}</strong><p>{item.fact}</p><small>{item.action}</small>
    </article>)}</div>
  </section></>
}
