/** 人力分析图表展示；复用宿主受控图表和主题，不读取数据、不维护独立绘图库。 */
import { ChartView } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanDecisionChart } from './decision-charts.ts'
import css from './decision-charts.module.css'

/** 一组分析图表；长列表按共享图表约定处理，缺失数据保留空态。 */
export function HumanDecisionCharts({ title, charts }: {
  readonly title: string
  readonly charts: readonly HumanDecisionChart[]
}) {
  return <section className={css.section} aria-label={title}><h2>{title}</h2><div className={css.grid}>
    {charts.map(chart => <div className={css.item} key={chart.title}><h3>{chart.title}{chart.spec?.unit ? `（${chart.spec.unit}）` : ''}</h3>
      {chart.spec ? <div className={css.chart}><ChartView spec={chart.spec} /></div>
        : <div className={css.empty}>暂无可核实数据</div>}
    </div>)}
  </div></section>
}
