/** 薪酬核算阶段总览：指标带、待办主队列与配对风险、批次节点摘要及全宽发薪前核对清单。 */
import { useMemo, useState } from 'react'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import { localDateText } from './hr-derived-utils.ts'
import { hrPayrollOverview, HR_PAYROLL_PENDING } from './hr-payroll-overview-viewmodel.ts'
import type { HrPayrollCheckState } from './hr-payroll-overview-model.ts'
import type { HrOverviewPart, HrResourceSchema } from './hr-resource-model.ts'
import { overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import css from './human-center.module.css'
import derivedCss from './hr-derived-views.module.css'
import overviewCss from './hr-overview.module.css'
import layout from './human-workbench-layout.module.css'

const RESOURCES = ['payroll-runs', 'payroll-items', 'payroll-variance-tasks'] as const
const PREVIEW_TODOS = 6

const PART_LABELS: Readonly<Record<string, string>> = {
  'payroll-runs': '工资批次',
  'payroll-items': '员工工资明细',
  'payroll-variance-tasks': '工资差异处理',
}

const CHECK_LABELS: Readonly<Record<HrPayrollCheckState, string>> = {
  ok: '正常',
  warn: '待核对',
  unknown: '数据不可用',
}

function rowsOf(part: HrOverviewPart | undefined) {
  return part?.state === 'ready' ? part.rows : undefined
}

/**
 * 渲染薪酬运行总览；按工资批次、员工明细与差异任务分别读取并展示派生核对提示。
 * @param props - schema 映射与可选的今天日期。
 * @returns 薪酬核算阶段总览。
 */
export function HrPayrollOverview({ schemaMap, today, period, onOpenRisk }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  readonly period?: string | undefined
  readonly onOpenRisk?: ((riskKey: string) => void) | undefined
}) {
  const { parts, loading, reload } = useHrOverviewRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const [expandedTodos, setExpandedTodos] = useState(false)
  const model = useMemo(() => hrPayrollOverview({
    runs: rowsOf(parts['payroll-runs']),
    items: rowsOf(parts['payroll-items']),
    tasks: rowsOf(parts['payroll-variance-tasks']),
    schemaMap,
    today: today ?? localDateText(),
    period,
  }), [parts, schemaMap, today, period])
  const notice = overviewPartNotice(parts, PART_LABELS, '部分薪酬数据不可用')
  const visibleTodos = expandedTodos ? model.todos : model.todos.slice(0, PREVIEW_TODOS)
  return <div className={derivedCss.view}>
    {notice !== undefined && <p className={derivedCss.note} role="status">{notice}</p>}
    {loading && <p className={derivedCss.message} role="status">正在读取薪酬运行数据…</p>}
    {!loading && <>
      <section className={layout.kpiSection} aria-label="薪酬运行关键指标">
        <div className={layout.metaRow}>
          <div className={layout.metaMain}>
            <h2 className={layout.kpiTitle}>{model.runTitle}</h2>
            <span className={layout.notice}>
              批次状态：{model.runStatus}；当前工资批次发薪前核对、关键节点与风险提示，不推算实发、个税或社保。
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

      <section className={derivedCss.panel} aria-label="薪酬待办清单">
        <header className={derivedCss.header}>
          <div>
            <h2>待办清单</h2>
            <p>按当前批次员工明细与差异任务逐条列出，点击可进入对应单据台账核对。</p>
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
        <section className={derivedCss.panel} aria-label="薪酬待处理与风险">
          <header className={derivedCss.header}>
            <div>
              <h2>待处理与风险</h2>
              <p>按当前批次明细字段派生，需在员工工资明细或发薪前校验视图继续核对。</p>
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

        <section className={derivedCss.panel} aria-label="工资批次关键节点">
          <header className={derivedCss.header}>
            <div>
              <h2>关键节点</h2>
              <p>按工资批次时间字段是否登记展示，不推断审批或发放流程顺序。</p>
            </div>
          </header>
          {model.milestones.length === 0
            ? <p className={derivedCss.message}>暂无工资批次节点数据。</p>
            : <ul className={overviewCss.milestoneList}>
              {model.milestones.map(item => <li key={item.id} className={overviewCss.milestoneItem} data-done={item.done}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </li>)}
            </ul>}
        </section>
      </div>

      <section className={derivedCss.panel} aria-label="发薪前核对清单">
        <header className={derivedCss.header}>
          <div>
            <h2>发薪前核对清单</h2>
            <p>按当前批次员工明细与差异任务字段派生，仅作核对提示，锁定与发放由后台流程校验。</p>
          </div>
        </header>
        {model.checks.length === 0
          ? <p className={derivedCss.message}>暂无工资批次，无法生成发薪前核对项。</p>
          : <ul className={overviewCss.checkList}>
            {model.checks.map(item => <li key={item.id} className={overviewCss.checkItem}>
              <div className={overviewCss.checkHead}>
                <strong>{item.label}</strong>
                <span className={overviewCss.checkBadge} data-state={item.state}>{CHECK_LABELS[item.state]}</span>
              </div>
              <span className={overviewCss.checkDetail}>{item.detail}</span>
              <small className={overviewCss.checkNote}>{item.note}</small>
            </li>)}
          </ul>}
      </section>

      <section className={derivedCss.panel} aria-label="薪酬口径与待接入">
        <details className={overviewCss.moreDetails}>
          <summary>口径与待接入说明</summary>
          <header className={derivedCss.header}>
            <div>
              <h2>口径与待接入</h2>
              <p>当前可计算的核对口径与尚未提供正式接口的薪酬能力。</p>
            </div>
          </header>
          <ul className={overviewCss.ruleList}>
            {model.rules.map(rule => <li key={rule}>{rule}</li>)}
          </ul>
          <div className={layout.cardGrid}>
            {HR_PAYROLL_PENDING.map(item => <div key={item.id} className={css.hrIntroStat}>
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
