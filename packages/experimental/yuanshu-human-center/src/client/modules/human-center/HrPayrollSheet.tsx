/** 工资表明细：按工资批次展示员工工资字段，不推算实发金额。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrViewToolbar } from './HrViewToolbar.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  fieldDisplay, formatCents, numericValue, rowId, sameId, scalarText, statusText,
} from './hr-derived-utils.ts'
import { matchesHrKeyword, matchesHrStatusLabel, schemaStatusOptions } from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import { useHrViewFilter } from './useHrViewFilter.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['payroll-runs', 'payroll-items'] as const

function empty(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function moneyCell(value: unknown): string {
  const formatted = formatCents(value)
  return formatted === undefined ? '—' : `${formatted} 元`
}

/**
 * 展示所选工资批次的员工工资明细与已登记金额。
 * @param props - 后台人力 schema 映射。
 * @returns 工资表明细视图。
 */
export function HrPayrollSheet({ schemaMap, period, filter: controlledFilter, onFilterChange }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly period?: string | undefined
  readonly filter?: HrViewFilter | undefined
  readonly onFilterChange?: ((filter: HrViewFilter) => void) | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const [filter, applyFilter] = useHrViewFilter(controlledFilter, onFilterChange)
  const [page, setPage] = useState(1)
  const changeFilter = useCallback((next: HrViewFilter) => { applyFilter(next); setPage(1) }, [applyFilter])
  const [selectedRunId, setSelectedRunId] = useState('')
  const statusOptions = useMemo(() => schemaStatusOptions(schemaMap['payroll-items']), [schemaMap])
  const model = useMemo(() => {
    const allRuns = rows['payroll-runs'] ?? []
    const scopedRuns = period === undefined || period === '' ? allRuns
      : allRuns.filter(run => scalarText(run.period)?.slice(0, 7) === period)
    const runs = [...scopedRuns].sort((left, right) => {
      const period = (scalarText(right.period) ?? '').localeCompare(scalarText(left.period) ?? '')
      return period !== 0 ? period : (scalarText(right.run_no) ?? '').localeCompare(scalarText(left.run_no) ?? '')
    })
    const run = runs.find(item => sameId(item.id, selectedRunId)) ?? runs[0]
    const items = run === undefined ? [] : (rows['payroll-items'] ?? []).filter(item => sameId(item.run_id, run.id))
    const allGrossKnown = items.length > 0 && items.every(item => numericValue(item.gross_cents) !== undefined && !empty(item.gross_cents))
    const grossTotal = allGrossKnown
      ? items.reduce((sum, item) => sum + (numericValue(item.gross_cents) ?? 0), 0)
      : undefined
    const statusLabel = (item: HrRecordRow): string =>
      statusText(schemaMap['payroll-items'], item) ?? '状态未知'
    const filteredItems = items.filter((item) => {
      const employee = fieldDisplay(schemaMap['payroll-items'], item, 'employee_id')
        ?? `员工 #${scalarText(item.employee_id) ?? '—'}`
      const label = statusLabel(item)
      const abnormal = empty(item.gross_cents) || empty(item.coefficient)
        || ((numericValue(item.variance_cents) ?? 0) !== 0)
      return matchesHrKeyword(filter.keyword, [employee, label, scalarText(item.coefficient),
        moneyCell(item.gross_cents), moneyCell(item.variance_cents)])
        && matchesHrStatusLabel(label, filter, statusOptions)
        && (!filter.onlyAbnormal || abnormal)
    })
    const rowsView = filteredItems.map(item => ({
      key: rowId(item) ?? '',
      employee: fieldDisplay(schemaMap['payroll-items'], item, 'employee_id') ?? `员工 #${scalarText(item.employee_id) ?? '—'}`,
      status: statusLabel(item),
      coefficient: fieldDisplay(schemaMap['payroll-items'], item, 'coefficient') ?? '—',
      base: moneyCell(item.performance_base_cents),
      gross: moneyCell(item.gross_cents),
      deduction: moneyCell(item.deduction_cents),
      recovery: moneyCell(item.recovery_cents),
      variance: moneyCell(item.variance_cents),
    }))
    return {
      runs, run, rowsView, totalAll: items.length,
      summary: { total: items.length, missingGross: items.filter(item => empty(item.gross_cents)).length, grossTotal },
    }
  }, [rows, schemaMap, selectedRunId, period, filter, statusOptions])
  const range = pageWindow(model.rowsView.length, page)
  const pageRows = model.rowsView.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])

  const runSchema = schemaMap['payroll-runs']
  return <HrDerivedFrame title="工资表明细" state={state} reload={reload}
    description="按工资批次展示员工明细中的已登记金额与状态；实发金额无正式字段，本视图不推算，锁定与发放以后台流程为准。">
    {model.runs.length === 0 ? <p className={css.message}>暂无可展示的工资批次。</p> : <>
      <div className={css.toolbar}>
        <label>工资批次
          <select aria-label="选择工资批次" value={rowId(model.run) ?? ''} onChange={(event) => { setSelectedRunId(event.currentTarget.value); setPage(1) }}>
            {model.runs.map((run) => {
              const id = rowId(run) ?? ''
              const period = scalarText(run.period)?.slice(0, 7) ?? ''
              const no = fieldDisplay(runSchema, run, 'run_no') ?? `#${id}`
              return <option key={id} value={id}>{period} · {no} · {statusText(runSchema, run) ?? '状态未知'}</option>
            })}
          </select>
        </label>
        {model.run !== undefined && <span className={css.hint}>批次状态：{statusText(runSchema, model.run) ?? '—'}</span>}
      </div>
      <HrViewToolbar ariaLabel="工资表明细筛选" filter={filter} onChange={changeFilter}
        statusOptions={statusOptions} resultText={`筛选后 ${model.rowsView.length} 条 / 共 ${model.totalAll} 条`} />
      <div className={css.statGrid}>
        <div className={css.stat}><span>员工明细</span><strong>{model.summary.total}</strong><small>当前批次可见记录</small></div>
        <div className={css.stat}><span>缺应发金额</span><strong>{model.summary.missingGross}</strong><small>应发字段为空或缺失</small></div>
        <div className={css.stat}><span>已登记应发合计</span><strong style={{ fontSize: 13 }}>{model.summary.grossTotal === undefined ? '— — —' : `${formatCents(model.summary.grossTotal) ?? '—'} 元`}</strong>
          <small>{model.summary.grossTotal === undefined ? '存在缺金额明细，不汇总' : '全部明细均有应发金额'}</small></div>
      </div>
      {model.rowsView.length === 0
        ? <p className={css.message}>
          {model.totalAll === 0 ? '当前批次暂无员工工资明细。' : '当前筛选条件下没有员工工资明细。'}
        </p>
        : <section className={css.panel} aria-label="工资表明细">
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead><tr>
                <th>员工</th><th>状态</th><th>绩效系数</th><th>绩效工资基数</th><th>应发工资</th>
                <th>扣发金额</th><th>补发金额</th><th>差额</th>{openRecord !== undefined && <th>操作</th>}
              </tr></thead>
              <tbody>{pageRows.map(row => <tr key={row.key}>
                <td>{row.employee}</td><td>{row.status}</td><td>{row.coefficient}</td><td>{row.base}</td>
                <td>{row.gross}</td><td>{row.deduction}</td><td>{row.recovery}</td><td>{row.variance}</td>
                {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                  onClick={() => { openRecord('payroll-items', '', row.key === '' ? undefined : row.key) }}>查看单据</button></td>}
              </tr>)}</tbody>
            </table>
          </div>
          <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="工资表明细分页" />
        </section>}
      <p className={css.hint}>应发、扣发、补发与差额均来自工资明细字段；“实发”需要后台正式计算口径，本视图不填推算值。</p>
    </>}
  </HrDerivedFrame>
}
