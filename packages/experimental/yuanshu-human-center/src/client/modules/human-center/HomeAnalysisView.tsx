/** 人力工作台“人力分析”展示：承载在职结构与司龄分布图表、人员角色统计以及 C 类待接入指标。 */
import { ChartView } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HUMAN_ANALYSIS_PENDING } from './home-viewmodel.ts'
import { humanOpsCharts } from './home-ops-viewmodel.ts'
import { HumanRoleStats } from './HumanRoleStats.tsx'
import type { HumanBoard } from './model.ts'
import type { HumanRoleStats as RoleStats } from './role-stats-source.ts'
import css from './human-center.module.css'
import chartCss from './human-ops-overview.module.css'

/** 展示在职人员结构、司龄分布、人员角色统计与待接入指标。 */
export function HomeAnalysisView({ board, loading, roleStats, roleLoading, roleError }: {
  readonly board: HumanBoard
  readonly loading: boolean
  readonly roleStats: RoleStats | undefined
  readonly roleLoading: boolean
  readonly roleError: boolean
}) {
  const charts = humanOpsCharts(board)
  return <>
    <div className={chartCss.chartGrid}>
      {charts.map(chart => <section key={chart.id} className={chartCss.panel} aria-label={chart.title}>
        <header className={chartCss.panelHeader}>
          <h2>{chart.title}</h2>
          <span>{chart.note}</span>
        </header>
        {chart.spec !== undefined
          ? <div className={chartCss.chart}><ChartView spec={chart.spec} /></div>
          : <p className={chartCss.empty}>{loading ? '正在读取数据…' : chart.empty}</p>}
      </section>)}
    </div>
    <HumanRoleStats stats={roleStats} loading={roleLoading} error={roleError} />
    <section className={css.panel} aria-label="待接入分析指标">
      <header>
        <h2>待接入分析指标</h2>
        <span>缺少正式聚合口径时保留占位，不填 0</span>
      </header>
      <div className={css.hrIntroGrid}>
        {HUMAN_ANALYSIS_PENDING.map(item => <div className={css.hrIntroStat} key={item.label}>
          <span>{item.label} <span className={css.hrTag} data-tone="warn">C · 待接入</span></span>
          <strong>— — —</strong>
          <small>{item.detail} · 来源：暂无正式聚合接口</small>
        </div>)}
      </div>
    </section>
  </>
}
