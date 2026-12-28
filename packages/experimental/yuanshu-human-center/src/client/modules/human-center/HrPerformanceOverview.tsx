/** 绩效与培养阶段总览：指标带、待办主队列与配对周期进度、风险摘要分区展示。 */
import { useMemo, useState } from 'react'
import { HrQuickActions } from './HrQuickActions.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import { localDateText } from './hr-derived-utils.ts'
import { hrPerformanceOverview, HR_PERFORMANCE_PENDING } from './hr-performance-overview-viewmodel.ts'
import type { HrOverviewPart, HrResourceSchema } from './hr-resource-model.ts'
import type { HumanRecordCount } from './records-source.ts'
import { overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import css from './human-center.module.css'
import derivedCss from './hr-derived-views.module.css'
import overviewCss from './hr-overview.module.css'
import layout from './human-workbench-layout.module.css'

const RESOURCES = ['performance-cycles', 'performance-results', 'performance-appeals', 'improvement-plans'] as const
const PREVIEW_TODOS = 6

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
  const openRecord = useHrOpenRecord()
  const [expandedTodos, setExpandedTodos] = useState(false)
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
  const visibleTodos = expandedTodos ? model.todos : model.todos.slice(0, PREVIEW_TODOS)
  return <div className={derivedCss.view}>
    <HrQuickActions title="绩效快捷办理"
      description="新建绩效周期、月度目标、绩效结果或改进计划；保存后自动刷新绩效运行数据。"
      schemaMap={schemaMap} onSaved={reload}
      actions={[
        { id: 'performance-cycle', label: '新建绩效周期', resource: 'performance-cycles',
          description: '登记绩效月份、周期编号及目标、评分、校准与反馈截止日期。',
          includeFields: ['period', 'cycle_no', 'target_due_date', 'scoring_start_date', 'scoring_end_date',
            'calibration_end_date', 'feedback_end_date'] },
        { id: 'performance-goal', label: '新建月度目标', resource: 'performance-goals',
          description: '为员工在绩效周期内登记目标、目标值、权重与证据要求。',
          includeFields: ['employee_id', 'cycle_id', 'goal_title', 'target_description', 'baseline_value', 'target_value',
            'measure_unit', 'weight_bps', 'evidence_requirement'] },
        { id: 'performance-result', label: '录入绩效结果', resource: 'performance-results',
          description: '登记员工校准分、绩效系数、一票否决与反馈纪要。',
          includeFields: ['employee_id', 'cycle_id', 'calibration_score', 'coefficient', 'calibration_reason',
            'veto_flag', 'spread_warning', 'feedback_note'] },
        { id: 'improvement-plan', label: '新建改进计划', resource: 'improvement-plans',
          description: '登记改进周期、观察月数、资源支持与评估结果。',
          includeFields: ['employee_id', 'plan_no', 'start_date', 'end_date', 'observation_months', 'resource_support',
            'redline_flag', 'loss_reason'] },
      ]} />
    {notice !== undefined && <p className={derivedCss.note} role="status">{notice}</p>}
    {loading && <p className={derivedCss.message} role="status">正在读取绩效运行数据…</p>}
    {!loading && <>
      <section className={layout.kpiSection} aria-label="绩效运行关键指标">
        <div className={layout.metaRow}>
          <div className={layout.metaMain}>
            <h2 className={layout.kpiTitle}>{model.cycleTitle}</h2>
            <span className={layout.notice}>
              周期状态：{model.cycleStatus}；当前周期时间窗口、结果核对、申诉与改进计划提醒，全部按现有字段派生，不推算评分结果。
            </span>
          </div>
          <button type="button" className={derivedCss.actionButton} disabled={loading} onClick={reload}>刷新</button>
        </div>
        <div className={css.hrIntroGrid}>
          {model.kpis.map(kpi => <div key={kpi.id} className={css.hrIntroStat} data-tone={kpi.tone}>
            <span>{kpi.label}</span>
            <strong>{kpi.value}</strong>
            <small>{kpi.note}</small>
          </div>)}
        </div>
      </section>

      <section className={derivedCss.panel} aria-label="绩效待办清单">
        <header className={derivedCss.header}>
          <div>
            <h2>待办清单</h2>
            <p>按当前周期结果、申诉与改进计划逐条列出，点击可直接进入对应单据台账核对。</p>
          </div>
          <div className={derivedCss.toolbar}>
            <span className={layout.pill}>共 {model.todos.length} 项</span>
            {model.todos.length > PREVIEW_TODOS && <button type="button" className={derivedCss.actionButton}
              onClick={() => { setExpandedTodos(value => !value) }}>
              {expandedTodos ? '收起' : `展开全部 ${model.todos.length} 项`}
            </button>}
          </div>
        </header>
        {model.todos.length === 0
          ? <p className={derivedCss.message}>{model.todoNote}</p>
          : <div className={derivedCss.tableWrap}>
            <table className={`${derivedCss.table} ${layout.actionTable}`}>
              <thead><tr><th>类型</th><th>对象</th><th>事项</th><th>操作</th></tr></thead>
              <tbody>{visibleTodos.map(item => <tr key={item.key}>
                <td><span className={derivedCss.tag} data-tone={item.tone === 'warn' ? 'warn' : undefined}>{item.type}</span></td>
                <td>{item.target}</td>
                <td>{item.detail}</td>
                <td><button type="button" className={derivedCss.actionButton} disabled={openRecord === undefined}
                  onClick={() => { openRecord?.(item.resource, item.keyword, item.recordId) }}>{item.actionLabel}</button></td>
              </tr>)}</tbody>
            </table>
          </div>}
      </section>

      <div className={layout.bottomGrid}>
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
              <p>按当前周期结果、申诉与改进计划字段统计，点击可进入办理视图继续核对。</p>
            </div>
          </header>
          {model.risks.length === 0
            ? <p className={derivedCss.message}>{model.riskNote}</p>
            : <div className={layout.cardGrid}>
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

      <section className={derivedCss.panel} aria-label="绩效口径与暂未开放">
        <details className={overviewCss.moreDetails}>
          <summary>口径与暂未开放说明</summary>
          <header className={derivedCss.header}>
            <div>
              <h2>口径与暂未开放</h2>
              <p>当前可计算的统计口径与尚未提供正式接口的绩效能力。</p>
            </div>
          </header>
          <ul className={overviewCss.ruleList}>
            {model.rules.map(rule => <li key={rule}>{rule}</li>)}
          </ul>
          <div className={layout.cardGrid}>
            {HR_PERFORMANCE_PENDING.map(item => <div key={item.id} className={css.hrIntroStat}>
              <span>{item.label} <span className={css.hrTag} data-tone="warn">暂未开放</span></span>
              <strong>— — —</strong>
              <small>{item.note}</small>
            </div>)}
          </div>
        </details>
      </section>
    </>}
  </div>
}
