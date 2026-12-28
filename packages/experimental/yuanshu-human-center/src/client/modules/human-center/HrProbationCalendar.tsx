/** 试用期届满日历：按试用评估截止日期展示月度分布，并提示超期未评估记录。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  dateOnly, daysFromToday, fieldDisplay, localDateText, rowId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['probation-reviews'] as const
const DONE_STATUS = new Set(['PASSED', 'FAILED', 'EXTENDED'])
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'] as const

function monthAdd(month: string, delta: number): string {
  const [yearText, monthText] = month.split('-')
  const date = new Date(Number(yearText), Number(monthText) - 1 + delta, 1)
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function isOpen(status: string | undefined): boolean {
  return status !== undefined && !DONE_STATUS.has(status)
}

/**
 * 展示试用期届满日历与待办超期列表；不自动给出转正结论。
 * @param props - 后台人力 schema 映射、可选的今天日期与风险卡初始筛选。
 * @returns 试用期届满日历视图。
 */
export function HrProbationCalendar({ schemaMap, today, initialFocus }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  /** 从风险卡进入时的初始筛选标识。 */
  readonly initialFocus?: string | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const todayText = today ?? localDateText()
  const [month, setMonth] = useState(() => todayText.slice(0, 7))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'overdue' | 'month'>(() =>
    initialFocus === 'focus:probation-overdue' ? 'overdue' : initialFocus === 'focus:probation-due' ? 'month' : 'all')
  const [page, setPage] = useState(1)
  const schema = schemaMap['probation-reviews']
  const model = useMemo(() => {
    const records = (rows['probation-reviews'] ?? []).flatMap((row) => {
      const due = dateOnly(row.due_date)
      if (due === undefined) return []
      const status = statusRaw(schema, row)
      const remaining = daysFromToday(due, todayText)
      return [{
        key: rowId(row) ?? due, row, due, status, remaining,
        name: fieldDisplay(schema, row, 'employee_id') ?? `员工 #${scalarText(row.employee_id) ?? '—'}`,
        reviewNo: fieldDisplay(schema, row, 'review_no'),
        reviewDate: dateOnly(row.review_date),
        statusLabel: statusText(schema, row) ?? '状态未知',
        overdue: isOpen(status) && remaining !== undefined && remaining < 0,
        open: isOpen(status),
      }]
    })
    const byDate = new Map<string, typeof records>()
    for (const record of records) {
      const list = byDate.get(record.due) ?? []
      list.push(record)
      byDate.set(record.due, list)
    }
    const open = records.filter(record => record.open).sort((left, right) => left.due.localeCompare(right.due))
    const [yearText, monthText] = month.split('-')
    const year = Number(yearText), monthNumber = Number(monthText)
    const firstWeekday = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, monthNumber, 0).getDate()
    const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7
    const cells = Array.from({ length: totalCells }, (_, index) => {
      const day = index - firstWeekday + 1
      if (day < 1 || day > daysInMonth) return { key: `empty-${index}`, day: undefined, date: undefined }
      const date = `${month}-${String(day).padStart(2, '0')}`
      return { key: date, day, date }
    })
    return {
      records, byDate, open, cells,
      summary: {
        total: records.length,
        overdue: records.filter(record => record.overdue).length,
        thisMonth: records.filter(record => record.due.slice(0, 7) === todayText.slice(0, 7) && record.open).length,
        done: records.filter(record => !record.open).length,
      },
    }
  }, [rows, schema, month, todayText])
  const keyword = query.trim().toLowerCase()
  const visibleOpen = useMemo(() => model.open.filter((record) => {
    if (filter === 'overdue' && !record.overdue) return false
    if (filter === 'month' && record.due.slice(0, 7) !== todayText.slice(0, 7)) return false
    return keyword === '' || [record.name, record.reviewNo ?? '', record.statusLabel].join(' ').toLowerCase().includes(keyword)
  }), [model.open, filter, keyword, todayText])
  const range = pageWindow(visibleOpen.length, page)
  const pageItems = visibleOpen.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])

  return <HrDerivedFrame title="试用期届满日历" state={state} reload={reload}
    description="按试用评估截止日期展示届满分布；系统不自动判定转正，超期记录仅提示核实。">
    {model.records.length === 0 ? <p className={css.message}>暂无可展示的试用评估截止日期。</p> : <>
      <div className={css.statGrid}>
        <div className={css.stat}><span>有截止日期的评估</span><strong>{model.summary.total}</strong><small>当前账号可见范围</small></div>
        <div className={css.stat}><span>已超期未完成</span><strong>{model.summary.overdue}</strong><small>截止日期早于今天且未完成评估</small></div>
        <div className={css.stat}><span>本月待完成</span><strong>{model.summary.thisMonth}</strong><small>截止日期在本月</small></div>
        <div className={css.stat}><span>已形成结论</span><strong>{model.summary.done}</strong><small>通过、未通过或已延期</small></div>
      </div>
      {model.summary.overdue > 0 && <p className={css.alert}>有 {model.summary.overdue} 条试用评估已超过截止日期且未完成；请核实评估进度，系统不会自动判定通过。</p>}
      <section className={css.panel} aria-label="试用期届满月历">
        <div className={css.toolbar}>
          <button type="button" className={css.actionButton} onClick={() => { setMonth(value => monthAdd(value, -1)) }}>上个月</button>
          <strong>{month.replace('-', ' 年 ')} 月</strong>
          <button type="button" className={css.actionButton} onClick={() => { setMonth(value => monthAdd(value, 1)) }}>下个月</button>
        </div>
        <div className={css.calendar}>
          <div className={css.calendarWeekdays}>{WEEKDAYS.map(day => <span key={day}>{day}</span>)}</div>
          <div className={css.calendarGrid}>
            {model.cells.map((cell) => {
              const events = cell.date === undefined ? [] : model.byDate.get(cell.date) ?? []
              return <div key={cell.key} className={css.dayCell} data-muted={cell.date === undefined ? 'true' : undefined}>
                {cell.day !== undefined && <div className={css.dayNumber}>{cell.day}</div>}
                {events.slice(0, 3).map(event => <span key={event.key} className={css.event}
                  data-tone={event.overdue ? 'danger' : event.open ? 'accent' : undefined}
                  title={`${event.name} · ${event.statusLabel} · 截止 ${event.due}`}>
                  {event.name} · {event.statusLabel}
                </span>)}
                {events.length > 3 && <span className={css.cellMuted}>+{events.length - 3} 条</span>}
              </div>
            })}
          </div>
        </div>
      </section>
      <section className={css.panel} aria-label="试用期待办与超期">
        <div className={css.toolbar}>
          <strong>待办与超期</strong>
          <label>搜索<input type="search" aria-label="搜索试用评估" placeholder="按员工、评估编号或状态搜索"
            value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></label>
          <button type="button" className={css.actionButton} aria-pressed={filter === 'all'}
            onClick={() => { setFilter('all'); setPage(1) }}>全部 {model.open.length}</button>
          <button type="button" className={css.actionButton} aria-pressed={filter === 'overdue'}
            onClick={() => { setFilter('overdue'); setPage(1) }}>已超期 {model.summary.overdue}</button>
          <button type="button" className={css.actionButton} aria-pressed={filter === 'month'}
            onClick={() => { setFilter('month'); setPage(1) }}>本月待完成 {model.summary.thisMonth}</button>
          <span className={css.hint}>共 {visibleOpen.length} / {model.open.length} 条</span>
          {filter !== 'all' && <span className={css.tag} data-tone="warn">
            {`当前筛选：${filter === 'overdue' ? '已超期' : '本月待完成'}`}
          </span>}
        </div>
        {model.open.length === 0 ? <p className={css.hint}>当前范围内没有未完成的试用评估。</p>
          : visibleOpen.length === 0 ? <p className={css.hint}>没有匹配的待办评估。</p> : <>
            <div className={css.tableWrap}>
              <table className={css.table}>
                <thead><tr>
                  <th>员工</th><th>评估编号</th><th>截止日期</th><th>剩余天数</th><th>状态</th><th>评估日期</th>
                  {openRecord !== undefined && <th>操作</th>}
                </tr></thead>
                <tbody>{pageItems.map(record => <tr key={record.key}>
                  <td>{record.name}</td>
                  <td>{record.reviewNo ?? '—'}</td>
                  <td>{record.due}</td>
                  <td>{record.remaining === undefined ? '—' : record.remaining < 0
                    ? <span className={css.tag} data-tone="danger">超期 {-record.remaining} 天</span>
                    : record.remaining === 0 ? '今天' : `${record.remaining} 天`}</td>
                  <td>{record.statusLabel}</td>
                  <td>{record.reviewDate ?? '—'}</td>
                  {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                    onClick={() => { openRecord('probation-reviews', record.reviewNo ?? '') }}>查看单据</button></td>}
                </tr>)}</tbody>
              </table>
            </div>
            <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="试用评估待办分页" />
          </>}
      </section>
    </>}
  </HrDerivedFrame>
}
