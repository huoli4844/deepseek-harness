/** 人力工作台“人力分析”展示：复用现有生命周期真实口径，缺口指标保留 C 类待接入占位。 */
import { HUMAN_ANALYSIS_PENDING } from './home-viewmodel.ts'
import { HumanDecisionScreen } from './HumanDecisionScreen.tsx'
import { HumanScreen } from './HumanScreen.tsx'
import type { HumanDecisionBoard } from './decision-model.ts'
import type { HumanBoard, HumanRecordItem } from './model.ts'
import css from './human-center.module.css'

/** 汇总已有生命周期指标、结构图与单人/岗位图表，并明确标出缺少正式口径的指标。 */
export function HomeAnalysisView({ board, records, loading, recordsLoading, error, decision }: {
  readonly board: HumanBoard
  readonly records: readonly HumanRecordItem[]
  readonly loading: boolean
  readonly recordsLoading: boolean
  readonly error: boolean
  readonly decision: HumanDecisionBoard
}) {
  return <>
    <HumanScreen board={board} records={records} loading={loading} recordsLoading={recordsLoading} error={error} />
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
    <HumanDecisionScreen board={decision} section="people" />
  </>
}
