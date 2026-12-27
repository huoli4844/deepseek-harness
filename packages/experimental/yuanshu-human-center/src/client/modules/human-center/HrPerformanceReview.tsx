/** 绩效结果确认视图：汇总状态、系数缺项、改档与差异预警，不执行锁定或批量确认。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrViewToolbar } from './HrViewToolbar.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  fieldDisplay, rowId, sameId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import {
  matchesHrKeyword, matchesHrStatusLabel, schemaStatusOptions,
} from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import { PERFORMANCE_REVIEW_ISSUE_LABELS } from './hr-performance-overview-viewmodel.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import { useHrViewFilter } from './useHrViewFilter.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['performance-results', 'performance-cycles'] as const

function empty(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function booleanFlag(value: unknown): boolean | undefined {
  if (value === true || value === false) return value
  if (value === 'true' || value === 'false') return value === 'true'
  return undefined
}

/**
 * 展示绩效结果字段、改档留痕、差异预警与一票否决。
 * @param props - 后台人力 schema 映射。
 * @returns 绩效结果确认视图。
 */
export function HrPerformanceReview({ schemaMap, cycleId, filter: controlledFilter, onFilterChange }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly cycleId?: string | undefined
  readonly filter?: HrViewFilter | undefined
  readonly onFilterChange?: ((filter: HrViewFilter) => void) | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const [filter, applyFilter] = useHrViewFilter(controlledFilter, onFilterChange)
  const [page, setPage] = useState(1)
  const changeFilter = useCallback((next: HrViewFilter) => { applyFilter(next); setPage(1) }, [applyFilter])
  const schema = schemaMap['performance-results']
  const cycleSchema = schemaMap['performance-cycles']
  const statusOptions = useMemo(() => schemaStatusOptions(schema), [schema])
  const model = useMemo(() => {
    const allResults = rows['performance-results'] ?? []
    const results = cycleId === undefined || cycleId === ''
      ? allResults : allResults.filter(row => sameId(row.cycle_id, cycleId))
    const cycles = new Map((rows['performance-cycles'] ?? []).flatMap((row) => {
      const id = rowId(row)
      return id === undefined ? [] : [[id, row] as const]
    }))
    const cycleLabel = (row: HrRecordRow): string => {
      const id = scalarText(row.cycle_id)
      const cycle = id === undefined ? undefined : cycles.get(id)
      if (cycle === undefined) return fieldDisplay(schema, row, 'cycle_id') ?? '—'
      const period = scalarText(cycle.period)?.slice(0, 7)
      const no = fieldDisplay(cycleSchema, cycle, 'cycle_no')
      return [no, period].filter((part): part is string => part !== undefined && part !== '').join(' · ') || `周期 #${id}`
    }
    const items = results.map((row) => {
      const spread = booleanFlag(row.spread_warning)
      const veto = booleanFlag(row.veto_flag)
      const calibration = !empty(row.calibration_reason) || !empty(row.calibration_score)
      const missingCoefficient = empty(row.coefficient)
      return {
        key: rowId(row) ?? '',
        employee: fieldDisplay(schema, row, 'employee_id') ?? `员工 #${scalarText(row.employee_id) ?? '—'}`,
        cycle: cycleLabel(row),
        coefficient: fieldDisplay(schema, row, 'coefficient') ?? '未填写',
        calibrationScore: fieldDisplay(schema, row, 'calibration_score') ?? '—',
        calibrationReason: fieldDisplay(schema, row, 'calibration_reason') ?? '—',
        spread, veto, calibration, missingCoefficient,
        statusLabel: statusText(schema, row) ?? '状态未知',
        status: statusRaw(schema, row),
        feedback: scalarText(row.feedback_at)?.slice(0, 16).replace('T', ' ') ?? '—',
      }
    })
    const filtered = items.filter((item) => {
      const abnormal = item.status !== 'CONFIRMED' || item.missingCoefficient
        || item.spread === true || item.veto === true
      const issueMatch = filter.issue === '' ? true
        : filter.issue === 'unconfirmed' ? item.status !== 'CONFIRMED'
          : filter.issue === 'missing-coefficient' ? item.missingCoefficient
            : filter.issue === 'spread' ? item.spread === true
              : filter.issue === 'veto' ? item.veto === true : true
      return matchesHrKeyword(filter.keyword, [item.employee, item.cycle, item.coefficient,
        item.calibrationReason, item.statusLabel])
        && matchesHrStatusLabel(item.statusLabel, filter, statusOptions)
        && (!filter.onlyAbnormal || abnormal) && issueMatch
    })
    return {
      items: filtered,
      totalAll: items.length,
      summary: {
        total: filtered.length,
        unconfirmed: filtered.filter(item => item.status !== 'CONFIRMED').length,
        missingCoefficient: filtered.filter(item => item.missingCoefficient).length,
        spread: filtered.filter(item => item.spread === true).length,
        veto: filtered.filter(item => item.veto === true).length,
        calibrated: filtered.filter(item => item.calibration).length,
      },
    }
  }, [rows, schema, cycleSchema, cycleId, filter, statusOptions])
  const range = pageWindow(model.items.length, page)
  const pageItems = model.items.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])

  return <HrDerivedFrame title="绩效结果确认" state={state} reload={reload}
    description="按绩效结果字段展示确认状态、绩效系数缺项、校准改档、评分差异预警与一票否决；锁定与确认动作以后台状态流转为准。">
    <HrViewToolbar ariaLabel="绩效结果确认筛选" filter={filter} onChange={changeFilter}
      statusOptions={statusOptions} issueLabel={filter.issue === '' ? undefined : PERFORMANCE_REVIEW_ISSUE_LABELS[filter.issue]}
      resultText={`筛选后 ${model.items.length} 条 / 共 ${model.totalAll} 条`} />
    <div className={css.statGrid}>
      <div className={css.stat}><span>绩效结果</span><strong>{model.summary.total}</strong><small>当前账号可见范围</small></div>
      <div className={css.stat}><span>未确认</span><strong>{model.summary.unconfirmed}</strong><small>状态不是已确认</small></div>
      <div className={css.stat}><span>缺绩效系数</span><strong>{model.summary.missingCoefficient}</strong><small>系数为空或缺失</small></div>
      <div className={css.stat}><span>改档记录</span><strong>{model.summary.calibrated}</strong><small>存在校准分或校准原因</small></div>
      <div className={css.stat}><span>评分差异预警</span><strong>{model.summary.spread}</strong><small>字段标记为是</small></div>
      <div className={css.stat}><span>一票否决</span><strong>{model.summary.veto}</strong><small>字段标记为是</small></div>
    </div>
    {(model.summary.missingCoefficient > 0 || model.summary.veto > 0) && <p className={css.alert}>
      存在缺绩效系数或一票否决的绩效结果；请核实后在后台按正式流程处理，本视图不提供批量确认或锁定。
    </p>}
    <section className={css.panel} aria-label="绩效结果字段核对">
      {model.items.length === 0 ? <p className={css.message}>暂无可展示的绩效结果或没有符合筛选条件的记录。</p> : <>
        <div className={css.tableWrap}>
          <table className={css.table}>
            <thead><tr>
              <th>员工</th><th>绩效周期</th><th>绩效系数</th><th>校准分</th><th>校准原因</th>
              <th>评分差异预警</th><th>一票否决</th><th>状态</th><th>结果反馈时间</th>{openRecord !== undefined && <th>操作</th>}
            </tr></thead>
            <tbody>{pageItems.map(item => <tr key={item.key}>
              <td>{item.employee}</td><td>{item.cycle}</td>
              <td>{item.missingCoefficient ? <span className={css.tag} data-tone="danger">未填写</span> : item.coefficient}</td>
              <td>{item.calibrationScore}</td><td>{item.calibrationReason}</td>
              <td>{item.spread === undefined ? '—' : item.spread ? <span className={css.tag} data-tone="warn">是</span> : '否'}</td>
              <td>{item.veto === undefined ? '—' : item.veto ? <span className={css.tag} data-tone="danger">是</span> : '否'}</td>
              <td>{item.statusLabel}</td><td>{item.feedback}</td>
              {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                onClick={() => { openRecord('performance-results', '', item.key === '' ? undefined : item.key) }}>查看单据</button></td>}
            </tr>)}</tbody>
          </table>
        </div>
        <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="绩效结果分页" />
      </>}
    </section>
    <p className={css.hint}>改档与差异预警只按现有校准字段和布尔标记展示；原值留痕与锁定结果以后台记录为准。</p>
  </HrDerivedFrame>
}
