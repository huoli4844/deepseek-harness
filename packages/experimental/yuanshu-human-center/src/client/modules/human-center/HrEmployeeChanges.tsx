/** 员工变动对照：按现有异动单据展示变动类型、目标部门岗位与审批生效状态。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  dateOnly, fieldDisplay, formatCents, localDateText, rowId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['employee-changes'] as const
const OPEN_STATUS = new Set(['PENDING', 'SOURCE_APPROVED', 'APPROVED'])

type ChangeFilter = 'all' | 'pending' | 'applied' | 'overdue'

/**
 * 展示员工变动目标字段、审批状态与生效日期风险。
 * @param props - 后台人力 schema 映射与可选的今天日期。
 * @returns 员工变动对照视图。
 */
export function HrEmployeeChanges({ schemaMap, today }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const todayText = today ?? localDateText()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ChangeFilter>('all')
  const [page, setPage] = useState(1)
  const schema = schemaMap['employee-changes']
  const model = useMemo(() => {
    const records = rows['employee-changes'] ?? []
    const items = [...records].sort((left, right) =>
      (dateOnly(right.effective_date) ?? '').localeCompare(dateOnly(left.effective_date) ?? '')).map((row) => {
      const status = statusRaw(schema, row)
      const effective = dateOnly(row.effective_date)
      const overdue = effective !== undefined && effective < todayText
        && status !== undefined && OPEN_STATUS.has(status)
      return {
        key: rowId(row) ?? '',
        employee: fieldDisplay(schema, row, 'employee_id') ?? `员工 #${scalarText(row.employee_id) ?? '—'}`,
        changeNo: fieldDisplay(schema, row, 'change_no') ?? `#${rowId(row) ?? ''}`,
        keyword: scalarText(row.change_no) ?? '',
        changeType: fieldDisplay(schema, row, 'change_type') ?? '未填写',
        effective,
        statusLabel: statusText(schema, row) ?? '状态未知',
        overdue,
        rawStatus: status ?? '',
        department: fieldDisplay(schema, row, 'target_department_id') ?? '—',
        position: fieldDisplay(schema, row, 'target_position_id') ?? '—',
        grade: fieldDisplay(schema, row, 'target_job_grade') ?? '—',
        salary: formatCents(row.target_monthly_salary_cents),
        contractRequired: fieldDisplay(schema, row, 'contract_change_required') ?? '—',
        reason: fieldDisplay(schema, row, 'decision_reason'),
      }
    })
    return {
      items,
      summary: {
        total: items.length,
        pending: records.filter((row) => {
          const status = statusRaw(schema, row)
          return status === 'PENDING' || status === 'SOURCE_APPROVED'
        }).length,
        applied: records.filter(row => statusRaw(schema, row) === 'APPLIED').length,
        overdue: items.filter(item => item.overdue).length,
      },
    }
  }, [rows, schema, todayText])
  const keyword = query.trim().toLowerCase()
  const visibleItems = useMemo(() => model.items.filter((item) => {
    if (filter === 'pending' && item.rawStatus !== 'PENDING' && item.rawStatus !== 'SOURCE_APPROVED') return false
    if (filter === 'applied' && item.rawStatus !== 'APPLIED') return false
    if (filter === 'overdue' && !item.overdue) return false
    return keyword === '' || [item.employee, item.changeNo, item.changeType, item.department, item.position]
      .join(' ').toLowerCase().includes(keyword)
  }), [model.items, filter, keyword])
  const range = pageWindow(visibleItems.length, page)
  const pageItems = visibleItems.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])

  return <HrDerivedFrame title="员工变动对照" state={state} reload={reload}
    description="展示异动单据的变动类型、目标部门、拟任岗位/职级与审批生效状态；变更前信息以员工档案为准，本视图不做前后猜测。">
    <div className={css.statGrid}>
      <div className={css.stat}><span>变动单</span><strong>{model.summary.total}</strong><small>当前账号可见范围</small></div>
      <div className={css.stat}><span>待审批</span><strong>{model.summary.pending}</strong><small>待审批或待目标部门审批</small></div>
      <div className={css.stat}><span>已生效</span><strong>{model.summary.applied}</strong><small>审批状态为已生效</small></div>
      <div className={css.stat}><span>生效日已过未生效</span><strong>{model.summary.overdue}</strong><small>生效日早于今天且仍在审批中</small></div>
    </div>
    {model.summary.overdue > 0 && <p className={css.alert}>有 {model.summary.overdue} 条变动单生效日期早于今天但仍处于审批中，请核实审批进度或调整生效日期。</p>}
    <section className={css.panel} aria-label="员工变动清单">
      <div className={css.toolbar}>
        <label>搜索<input type="search" aria-label="搜索员工变动" placeholder="按员工、变动编号或部门搜索"
          value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></label>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'all'}
          onClick={() => { setFilter('all'); setPage(1) }}>全部 {model.summary.total}</button>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'pending'}
          onClick={() => { setFilter('pending'); setPage(1) }}>待审批 {model.summary.pending}</button>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'applied'}
          onClick={() => { setFilter('applied'); setPage(1) }}>已生效 {model.summary.applied}</button>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'overdue'}
          onClick={() => { setFilter('overdue'); setPage(1) }}>生效日已过未生效 {model.summary.overdue}</button>
        <span className={css.hint}>共 {visibleItems.length} / {model.items.length} 条</span>
      </div>
      {model.items.length === 0 ? <p className={css.message}>暂无可展示的员工变动记录。</p>
        : visibleItems.length === 0 ? <p className={css.hint}>没有匹配的员工变动记录。</p> : <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead><tr>
                <th>员工</th><th>变动编号</th><th>变动类型</th><th>生效日期</th><th>审批状态</th>
                <th>调入部门</th><th>拟任岗位</th><th>拟定职级</th><th>拟定月薪</th><th>需要变更合同</th>{openRecord !== undefined && <th>操作</th>}
              </tr></thead>
              <tbody>{pageItems.map(item => <tr key={item.key}>
                <td>{item.employee}</td><td>{item.changeNo}</td><td>{item.changeType}</td>
                <td>{item.effective ?? '—'}{item.overdue && <> <span className={css.tag} data-tone="danger">已过生效日</span></>}</td>
                <td>{item.statusLabel}</td><td>{item.department}</td><td>{item.position}</td><td>{item.grade}</td>
                <td>{item.salary === undefined ? '—' : `${item.salary} 元`}</td><td>{item.contractRequired}</td>
                {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                  onClick={() => { openRecord('employee-changes', item.keyword) }}>查看单据</button></td>}
              </tr>)}</tbody>
            </table>
          </div>
          <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="员工变动分页" />
        </>}
    </section>
    <p className={css.hint}>变动前部门、岗位、职级与薪酬需要员工档案数据；当前人力单据接口只返回变动后目标字段，因此未展示“变动前”列。</p>
  </HrDerivedFrame>
}
