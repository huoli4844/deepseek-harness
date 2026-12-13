/** 组织架构人力概览卡片：只显示视图模型提供的明确数值和数据来源，不请求后台。 */
import type { HrMetricCard } from './lifecycle-viewmodel.ts'
import css from './human-center.module.css'

/** 按内容区宽度自动换行，紧凑呈现人员状态、试用、合同和异动指标。 */
export function HumanMetrics({ cards }: { readonly cards: readonly HrMetricCard[] }) {
  const groups = [
    { title: '人员状态', labels: ['全部在职', '待入职', '试用期', '正式在职', '变动中', '离职办理中'] },
    { title: '用工风险与变动', labels: ['本月离职', '本月待转正', '试用期评估逾期', '合同 60 天内到期', '本月异动', '试用期流失率'] },
  ]
  return <div className={css.metricGroups}>{groups.map(group => <section className={css.metricGroup} key={group.title}
    aria-label={group.title}><h2>{group.title}</h2><div className={css.hrCards}>
      {group.labels.map((label) => {
        const card = cards.find(item => item.label === label)
        return <div className={css.hrCard} key={label}>
          <span>{label}</span><strong>{card?.value ?? '—'}</strong>
        </div>
      })}
    </div></section>)}</div>
}
