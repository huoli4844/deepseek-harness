/** 绩效与培养阶段总览：展示当前周期时间窗口、结果核对指标、待处理风险与口径占位。 */
import { useMemo } from 'react'
import { localDateText } from './hr-derived-utils.ts'
import { hrPerformanceOverview, HR_PERFORMANCE_PENDING } from './hr-performance-overview-viewmodel.ts'
import type { HrOverviewPart, HrResourceSchema } from './hr-resource-model.ts'
import type { HumanRecordCount } from './records-source.ts'
import { overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import css from './human-center.module.css'
import derivedCss from './hr-derived-views.module.css'
import overviewCss from './hr-overview.module.css'

const RESOURCES = ['performance-cycles', 'performance-results', 'performance-appeals', 'improvement-plans'] as const

const PART_LABELS: Readonly<Record<string, string>> = {
  'performance-cycles': '绩效周期',
  'performance-results': '绩效结果',
  'performance-appeals': '绩效申诉',
  'improvement-plans': '改进计划',
}

function rowsOf(part: HrOverviewPart | undefined) {
  return part?.state === 'ready' ? part.rows : undefined
}

/**
 * 渲染绩效运行总览；周期、结果、申诉与改进计划分别读取，部分不可用时保留提示与占位。
 * @param props - 培训记录计数、schema 映射与可选的今天日期。
 * @returns 绩效与培养阶段总览。
 */
export function HrPerformanceOverview({ counts, schemaMap, today, cycleId, onOpenRisk }: {
  readonly counts?: readonly HumanRecordCount[] | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  readonly cycleId?: string | undefined
  readonly onOpenRisk?: ((riskKey: string) => void) | undefined
}) {
  const { parts, loading, reload } = useHrOverviewRows(RESOURCES)
  const model = useMemo(() => hrPerformanceOverview({
    cycles: rowsOf(parts['performance-cycles']),
    results: rowsOf(parts['performance-results']),
    appeals: rowsOf(parts['performance-appeals']),
    plans: rowsOf(parts['improvement-plans']),
    schemaMap,
    counts,
    today: today ?? localDateText(),
    cycleId,
  }), [parts, schemaMap, counts, today, cycleId])
  const notice = overviewPartNotice(parts, PART_LABELS, '部分绩效数据不可用')
  return <div className={derivedCss.view}>
    <header className={derivedCss.header}>
      <div>
        <h2>绩效运行总览</h2>
        <p>当前周期时间窗口、结果核对、申诉与改进计划提醒；全部按现有字段派生，不推算评分结果。</p>
      </div>
      <button type="button" className={derivedCss.actionButton} disabled={loading} onClick={reload}>刷新</button>
    </header>
    {notice !== undefined && <p className={derivedCss.note} role="status">{notice}</p>}
    {loading && <p className={derivedCss.message} role="status">正在读取绩效运行数据…</p>}
    {!loading && <>
      <section className={derivedCss.panel} aria-label="绩效运行关键指标">
        <header className={derivedCss.header}>
          <div>
            <h2>{model.cycleTitle}</h2>
            <p>周期状态：{model.cycleStatus}</p>
          </div>
        </header>
        <div className={css.hrIntroGrid}>
          {model.kpis.map(kpi => <div key={kpi.id} className={css.hrIntroStat} data-tone={kpi.tone}>
            <span>{kpi.label}</span>
            <strong>{kpi.value}</strong>
            <small>{kpi.note}</small>
          </div>)}
        </div>
      </section>

      <div className={overviewCss.twoColumn}>
        <section className={derivedCss.panel} aria-label="考核周期进度">
          <header className={derivedCss.header}>
            <div>
              <h2>考核周期进度</h2>
              <p>{model.stageNote}</p>
            </div>
          </header>
          {model.stages.length === 0
            ? <p className={derivedCss.message}>暂无可展示的绩效周期日期。</p>
            : <ol className={overviewCss.stageList}>
              {model.stages.map(stage => <li key={stage.id} className={overviewCss.stageItem} data-state={stage.state}>
                <div className={overviewCss.stageHead}>
                  <span className={overviewCss.stageLabel}>{stage.label}</span>
                  <span className={overviewCss.stageBadge}>{stage.stateLabel}</span>
                </div>
                <span className={overviewCss.stageMeta}>{stage.dateText}</span>
                <span className={overviewCss.stageRemaining}>{stage.remaining}</span>
              </li>)}
            </ol>}
        </section>

        <section className={derivedCss.panel} aria-label="绩效待处理与风险">
          <header className={derivedCss.header}>
            <div>
              <h2>待处理与风险</h2>
              <p>按当前周期结果、申诉与改进计划字段统计，点击下方办理视图继续核对。</p>
            </div>
          </header>
          {model.risks.length === 0
            ? <p className={derivedCss.message}>{model.riskNote}</p>
            : <div className={css.hrIntroGrid}>
              {model.risks.map(risk => onOpenRisk === undefined
                ? <div key={risk.key} className={css.hrIntroStat} data-tone={risk.tone}>
                  <span>{risk.label}</span>
                  <strong>{risk.value}</strong>
                  <small>{risk.note}</small>
                </div>
                : <button type="button" key={risk.key} className={`${css.hrIntroStat} ${overviewCss.riskButton}`}
                  data-tone={risk.tone} onClick={() => { onOpenRisk(risk.key) }}>
                  <span>{risk.label}</span>
                  <strong>{risk.value}</strong>
                  <small>{risk.note}</small>
                </button>)}
            </div>}
        </section>
      </div>

      <section className={derivedCss.panel} aria-label="绩效口径与待接入">
        <details className={overviewCss.moreDetails}>
          <summary>口径与待接入说明</summary>
          <header className={derivedCss.header}>
            <div>
              <h2>口径与待接入</h2>
              <p>当前可计算的统计口径与尚未提供正式接口的绩效能力。</p>
            </div>
          </header>
          <ul className={overviewCss.ruleList}>
            {model.rules.map(rule => <li key={rule}>{rule}</li>)}
          </ul>
          <div className={css.hrIntroGrid}>
            {HR_PERFORMANCE_PENDING.map(item => <div key={item.id} className={css.hrIntroStat}>
              <span>{item.label} <span className={css.hrTag} data-tone="warn">C · 待接入</span></span>
              <strong>— — —</strong>
              <small>{item.note}</small>
            </div>)}
          </div>
        </details>
      </section>
    </>}
  </div>
}
