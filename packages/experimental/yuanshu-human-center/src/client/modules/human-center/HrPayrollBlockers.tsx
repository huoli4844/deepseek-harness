/** 薪酬发薪前校验：按工资批次列出缺项、差异明细与待处理差异任务，不自动修改金额。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrViewToolbar } from './HrViewToolbar.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  dateOnly, fieldDisplay, formatCents, numericValue, rowId, sameId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import {
  matchesHrKeyword, matchesHrStatusLabel, schemaStatusOptions,
} from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import { PAYROLL_BLOCKER_ISSUE_LABELS } from './hr-payroll-overview-viewmodel.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import { useHrViewFilter } from './useHrViewFilter.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['payroll-runs', 'payroll-items', 'payroll-variance-tasks'] as const
const TASK_CLOSED = new Set(['completed', 'archived', 'cancelled'])

function emptyValue(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function blockerReasons(row: HrRecordRow): readonly string[] {
  const reasons: string[] = []
  if (emptyValue(row.coefficient)) reasons.push('缺绩效系数')
  if (emptyValue(row.gross_cents)) reasons.push('缺应发工资')
  const variance = numericValue(row.variance_cents)
  if (variance !== undefined && variance !== 0) reasons.push(`差额 ${formatCents(variance) ?? String(variance)} 元`)
  return reasons
}

/**
 * 展示所选工资批次的缺项、差异与待处理差异任务。
 * @param props - 后台人力 schema 映射。
 * @returns 发薪前校验视图。
 */
export function HrPayrollBlockers({ schemaMap, period, filter: controlledFilter, onFilterChange }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly period?: string | undefined
  readonly filter?: HrViewFilter | undefined
  readonly onFilterChange?: ((filter: HrViewFilter) => void) | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const [filter, applyFilter] = useHrViewFilter(controlledFilter, onFilterChange)
  const [blockerPage, setBlockerPage] = useState(1)
  const [taskPage, setTaskPage] = useState(1)
  const changeFilter = useCallback((next: HrViewFilter) => {
    applyFilter(next)
    setBlockerPage(1)
    setTaskPage(1)
  }, [applyFilter])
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
    const itemIds = new Set(items.flatMap((item) => {
      const id = rowId(item)
      return id === undefined ? [] : [id]
    }))
    const blockerItems = items.flatMap((item) => {
      const reasons = blockerReasons(item)
      if (reasons.length === 0) return []
      return [{
        key: rowId(item) ?? '',
        item,
        reasons,
        employee: fieldDisplay(schemaMap['payroll-items'], item, 'employee_id') ?? `员工 #${scalarText(item.employee_id) ?? '—'}`,
        statusLabel: statusText(schemaMap['payroll-items'], item) ?? '状态未知',
      }]
    })
    const tasks = (rows['payroll-variance-tasks'] ?? []).filter((task) => {
      const itemId = rowId({ id: task.payroll_item_id })
      return itemId !== undefined && itemIds.has(itemId)
    })
    const openTasks = tasks.filter(task => !TASK_CLOSED.has(statusRaw(schemaMap['payroll-variance-tasks'], task) ?? ''))
    const allGrossKnown = items.length > 0
      && items.every(item => numericValue(item.gross_cents) !== undefined && !emptyValue(item.gross_cents))
    const grossTotal = allGrossKnown
      ? items.reduce((sum, item) => sum + (numericValue(item.gross_cents) ?? 0), 0)
      : undefined
    const issueMatcher = (item: HrRecordRow): boolean => {
      if (filter.issue === '') return true
      if (filter.issue === 'coefficient') return emptyValue(item.coefficient)
      if (filter.issue === 'gross') return emptyValue(item.gross_cents)
      if (filter.issue === 'variance') {
        const value = numericValue(item.variance_cents)
        return value !== undefined && value !== 0
      }
      if (filter.issue === 'tasks') return false
      return true
    }
    const filteredBlockers = blockerItems.filter(entry =>
      issueMatcher(entry.item)
      && matchesHrKeyword(filter.keyword, [entry.employee, entry.statusLabel, ...entry.reasons])
      && matchesHrStatusLabel(entry.statusLabel, filter, statusOptions))
    const blockerItemIds = new Set(filteredBlockers.flatMap((entry) => {
      const id = rowId(entry.item)
      return id === undefined ? [] : [id]
    }))
    const filteredTasks = openTasks.filter((task) => {
      const itemId = scalarText(task.payroll_item_id)
      const relatedId = itemId ?? ''
      const issueScoped = filter.issue === '' || filter.issue === 'tasks'
      if (!issueScoped && !blockerItemIds.has(relatedId)) return false
      const item = items.find(entry => sameId(entry.id, task.payroll_item_id))
      const employee = item === undefined ? undefined : fieldDisplay(schemaMap['payroll-items'], item, 'employee_id')
      return matchesHrKeyword(filter.keyword, [fieldDisplay(schemaMap['payroll-variance-tasks'], task, 'title'),
        employee, fieldDisplay(schemaMap['payroll-variance-tasks'], task, 'owner_user_id'),
        statusText(schemaMap['payroll-variance-tasks'], task)])
    })
    return {
      runs, run, items, blockerItems, filteredBlockers, filteredTasks, openTasks, tasks,
      unmatchedTasks: (rows['payroll-variance-tasks'] ?? []).length - tasks.length,
      summary: {
        missingCoefficient: items.filter(item => emptyValue(item.coefficient)).length,
        missingGross: items.filter(item => emptyValue(item.gross_cents)).length,
        variance: items.filter((item) => {
          const value = numericValue(item.variance_cents)
          return value !== undefined && value !== 0
        }).length,
        grossTotal,
      },
    }
  }, [rows, schemaMap, selectedRunId, period, filter, statusOptions])
  const blockerRange = pageWindow(model.filteredBlockers.length, blockerPage)
  const pageBlockers = model.filteredBlockers.slice(blockerRange.start, blockerRange.end)
  const taskRange = pageWindow(model.filteredTasks.length, taskPage)
  const pageTasks = model.filteredTasks.slice(taskRange.start, taskRange.end)
  const changeBlockerPage = useCallback((next: number) => { setBlockerPage(next) }, [])
  const changeTaskPage = useCallback((next: number) => { setTaskPage(next) }, [])

  return <HrDerivedFrame title="发薪前校验与差异汇总" state={state} reload={reload}
    description="按工资批次核对字段缺项、差额与待处理差异任务；不自动修改应发或实发金额，锁定与发放以后台流程为准。">
    {model.runs.length === 0 ? <p className={css.message}>暂无可展示的工资批次。</p> : <>
      <div className={css.toolbar}>
        <label>工资批次
          <select aria-label="选择工资批次" value={rowId(model.run) ?? ''} onChange={(event) => {
            setSelectedRunId(event.currentTarget.value)
            setBlockerPage(1)
            setTaskPage(1)
          }}>
            {model.runs.map((run) => {
              const id = rowId(run) ?? ''
              const period = scalarText(run.period)?.slice(0, 7) ?? ''
              const no = fieldDisplay(schemaMap['payroll-runs'], run, 'run_no') ?? `#${id}`
              return <option key={id} value={id}>{period} · {no} · {statusText(schemaMap['payroll-runs'], run) ?? '状态未知'}</option>
            })}
          </select>
        </label>
        {model.run !== undefined && <span className={css.hint}>差异复核状态：{fieldDisplay(schemaMap['payroll-runs'], model.run, 'variance_review_status') ?? '未填写'}</span>}
      </div>
      <HrViewToolbar ariaLabel="发薪前校验筛选" filter={filter} onChange={changeFilter}
        statusOptions={statusOptions} showAbnormal={false}
        issueLabel={filter.issue === '' ? undefined : PAYROLL_BLOCKER_ISSUE_LABELS[filter.issue]}
        resultText={`阻断 ${model.filteredBlockers.length} 条 · 待处理任务 ${model.filteredTasks.length} 条`} />
      {model.run === undefined ? <p className={css.message}>暂无可展示的工资批次。</p> : <>
        <div className={css.statGrid}>
          <div className={css.stat}><span>批次状态</span><strong style={{ fontSize: 13 }}>{statusText(schemaMap['payroll-runs'], model.run) ?? '—'}</strong><small>{model.items.length} 条员工明细</small></div>
          <div className={css.stat}><span>缺绩效系数</span><strong>{model.summary.missingCoefficient}</strong><small>系数为空或缺失</small></div>
          <div className={css.stat}><span>缺应发工资</span><strong>{model.summary.missingGross}</strong><small>应发金额为空或缺失</small></div>
          <div className={css.stat}><span>存在差额</span><strong>{model.summary.variance}</strong><small>差额不为 0 的明细</small></div>
          <div className={css.stat}><span>已登记应发合计</span><strong style={{ fontSize: 13 }}>{model.summary.grossTotal === undefined ? '— — —' : `${formatCents(model.summary.grossTotal) ?? '—'} 元`}</strong>
            <small>{model.summary.grossTotal === undefined ? '存在缺金额明细，不汇总' : '全部明细均有应发金额'}</small></div>
        </div>
        {(model.summary.missingCoefficient > 0 || model.summary.missingGross > 0) && <p className={css.alert}>
          存在缺绩效系数或应发金额的明细，已列入阻断项；请先补齐字段或按后台特批流程处理。
        </p>}
        <section className={css.panel} aria-label="发薪前阻断项">
          <div className={css.toolbar}><strong>阻断与差异明细</strong><span className={css.hint}>共 {model.filteredBlockers.length} 条</span></div>
          {model.filteredBlockers.length === 0
            ? <p className={css.hint}>
              {model.blockerItems.length === 0 ? '当前批次未发现缺系数、缺应发金额或非零差额明细。' : '当前筛选条件下没有阻断项。'}
            </p>
            : <div className={css.tableWrap}>
              <table className={css.table}>
                <thead><tr>
                  <th>员工</th><th>明细状态</th><th>阻塞项或差额</th>{openRecord !== undefined && <th>操作</th>}
                </tr></thead>
                <tbody>{pageBlockers.map(entry => <tr key={entry.key}>
                  <td>{entry.employee}</td><td>{entry.statusLabel}</td>
                  <td><div className={css.cellStack}>{entry.reasons.map(reason => <span key={reason}><span className={css.tag} data-tone="danger">{reason}</span></span>)}</div></td>
                  {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                    onClick={() => { openRecord('payroll-items', '', entry.key === '' ? undefined : entry.key) }}>查看单据</button></td>}
                </tr>)}</tbody>
              </table>
            </div>}
          <ListPagination page={blockerRange.page} pageCount={blockerRange.pageCount}
            onPage={changeBlockerPage} ariaLabel="发薪前阻断项分页" />
        </section>
        <section className={css.panel} aria-label="工资差异处理任务">
          <div className={css.toolbar}><strong>待处理差异任务</strong><span className={css.hint}>共 {model.filteredTasks.length} 条</span></div>
          {model.filteredTasks.length === 0
            ? <p className={css.hint}>
              {model.openTasks.length === 0 ? '当前批次没有待处理的工资差异任务。' : '当前筛选条件下没有待处理差异任务。'}
            </p>
            : <div className={css.tableWrap}>
              <table className={css.table}>
                <thead><tr>
                  <th>任务</th><th>关联员工</th><th>负责人</th><th>截止时间</th><th>状态</th>
                  {openRecord !== undefined && <th>操作</th>}
                </tr></thead>
                <tbody>{pageTasks.map((task) => {
                  const item = model.items.find(entry => sameId(entry.id, task.payroll_item_id))
                  return <tr key={rowId(task) ?? ''}>
                    <td>{fieldDisplay(schemaMap['payroll-variance-tasks'], task, 'title') ?? `任务 #${rowId(task) ?? ''}`}</td>
                    <td>{item === undefined ? '—' : fieldDisplay(schemaMap['payroll-items'], item, 'employee_id') ?? `员工 #${scalarText(item.employee_id) ?? '—'}`}</td>
                    <td>{fieldDisplay(schemaMap['payroll-variance-tasks'], task, 'owner_user_id') ?? '未指定'}</td>
                    <td>{dateOnly(task.deadline) ?? scalarText(task.deadline)?.slice(0, 16) ?? '—'}</td>
                    <td>{statusText(schemaMap['payroll-variance-tasks'], task) ?? '状态未知'}</td>
                    {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                      onClick={() => { openRecord('payroll-variance-tasks', scalarText(task.task_no) ?? '', rowId(task)) }}>查看单据</button></td>}
                  </tr>
                })}</tbody>
              </table>
            </div>}
          <ListPagination page={taskRange.page} pageCount={taskRange.pageCount}
            onPage={changeTaskPage} ariaLabel="待处理差异任务分页" />
          {model.unmatchedTasks > 0 && <p className={css.hint}>另有 {model.unmatchedTasks} 条差异任务关联的工资明细不在当前批次或权限范围内。</p>}
        </section>
        <p className={css.hint}>本视图仅汇总现有字段中的缺项和差异，不计算实发金额，也不替代后台锁定、审批与发放流程。</p>
      </>}
    </>}
  </HrDerivedFrame>
}
