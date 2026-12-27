/** 离职交接与权限回收看板：基于离职单与交接任务展示真实状态、超期与未回收项。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  dateOnly, daysFromToday, fieldDisplay, localDateText, rowId, sameId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['offboardings', 'offboarding-tasks'] as const
const TASK_DONE = new Set(['COMPLETED', 'WAIVED'])

type HandoverFilter = 'all' | 'open' | 'permission' | 'settlement' | 'overdue'

function rawText(row: HrRecordRow, field: string): string | undefined {
  return scalarText(row[field])
}

/**
 * 展示离职单的权限回收、结算状态与交接任务进度。
 * @param props - 后台人力 schema 映射与可选的今天日期。
 * @returns 离职交接看板视图。
 */
export function HrExitHandoverBoard({ schemaMap, today }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const todayText = today ?? localDateText()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<HandoverFilter>('all')
  const [offboardingPage, setOffboardingPage] = useState(1)
  const [taskPage, setTaskPage] = useState(1)
  const model = useMemo(() => {
    const offboardings = rows.offboardings ?? []
    const tasks = rows['offboarding-tasks'] ?? []
    const offboardingSchema = schemaMap.offboardings
    const taskSchema = schemaMap['offboarding-tasks']
    const byOffboarding = new Map<string, HrRecordRow[]>()
    const unlinked: HrRecordRow[] = []
    for (const task of tasks) {
      const key = rawText(task, 'offboarding_id')
      if (key === undefined || !offboardings.some(row => sameId(row.id, key))) {
        unlinked.push(task)
        continue
      }
      byOffboarding.set(key, [...(byOffboarding.get(key) ?? []), task])
    }
    const items = [...offboardings].sort((left, right) => {
      const leftDate = dateOnly(left.last_work_date) ?? ''
      const rightDate = dateOnly(right.last_work_date) ?? ''
      return rightDate.localeCompare(leftDate)
    }).map((row) => {
      const id = rowId(row) ?? ''
      const rowTasks = [...(byOffboarding.get(id) ?? [])].sort((left, right) => (dateOnly(left.due_date) ?? '9999').localeCompare(dateOnly(right.due_date) ?? '9999'))
      const done = rowTasks.filter(task => TASK_DONE.has(statusRaw(taskSchema, task) ?? '')).length
      const overdue = rowTasks.filter((task) => {
        const due = dateOnly(task.due_date)
        return due !== undefined && due < todayText && !TASK_DONE.has(statusRaw(taskSchema, task) ?? '')
      }).length
      const permission = rawText(row, 'permission_revoke_status')
      const settlement = rawText(row, 'settlement_status')
      return {
        id, row, tasks: rowTasks, done, overdue, permission, settlement,
        open: statusRaw(offboardingSchema, row) !== 'CLOSED',
        employee: fieldDisplay(offboardingSchema, row, 'employee_id') ?? `员工 #${scalarText(row.employee_id) ?? '—'}`,
        offboardingNo: fieldDisplay(offboardingSchema, row, 'offboarding_no') ?? `#${id}`,
        keyword: scalarText(row.offboarding_no) ?? '',
        permissionLabel: fieldDisplay(offboardingSchema, row, 'permission_revoke_status'),
        settlementLabel: fieldDisplay(offboardingSchema, row, 'settlement_status'),
        statusLabel: statusText(offboardingSchema, row) ?? '状态未知',
      }
    })
    const openTasks = items.flatMap(item => item.tasks.filter(task => !TASK_DONE.has(statusRaw(taskSchema, task) ?? ''))
      .map(task => ({
        key: `${item.id}-${rowId(task) ?? ''}`,
        task,
        offboarding: item.offboardingNo,
        employee: item.employee,
        type: fieldDisplay(taskSchema, task, 'task_type') ?? fieldDisplay(taskSchema, task, 'task_no') ?? `任务 #${rowId(task) ?? ''}`,
        owner: fieldDisplay(taskSchema, task, 'owner_user_id'),
        due: dateOnly(task.due_date),
        statusLabel: statusText(taskSchema, task) ?? '状态未知',
        keyword: scalarText(task.task_no) ?? '',
        remaining: dateOnly(task.due_date) === undefined ? undefined : daysFromToday(dateOnly(task.due_date) ?? todayText, todayText),
      })))
    const summary = {
      total: items.length,
      active: items.filter(item => statusRaw(offboardingSchema, item.row) !== 'CLOSED').length,
      permissionPending: items.filter(item => item.permission === 'PENDING').length,
      settlementPending: items.filter(item => item.settlement === 'PENDING').length,
      overdueTasks: openTasks.filter(task => task.remaining !== undefined && task.remaining < 0).length,
    }
    return { items, openTasks, unlinked, summary }
  }, [rows, schemaMap, todayText])
  const keyword = query.trim().toLowerCase()
  const visibleItems = useMemo(() => model.items.filter((item) => {
    if (filter === 'open' && !item.open) return false
    if (filter === 'permission' && item.permission !== 'PENDING') return false
    if (filter === 'settlement' && item.settlement !== 'PENDING') return false
    if (filter === 'overdue' && item.overdue === 0) return false
    return keyword === '' || item.employee.toLowerCase().includes(keyword)
      || item.offboardingNo.toLowerCase().includes(keyword)
  }), [model.items, filter, keyword])
  const visibleTaskOffboardings = useMemo(() => new Set(visibleItems.map(item => item.offboardingNo)),
    [visibleItems])
  const visibleTasks = useMemo(() => model.openTasks.filter(task =>
    (filter === 'all' || visibleTaskOffboardings.has(task.offboarding))
    && (keyword === '' || [task.employee, task.offboarding, task.type, task.owner ?? ''].join(' ').toLowerCase().includes(keyword))),
  [model.openTasks, filter, keyword, visibleTaskOffboardings])
  const offboardingRange = pageWindow(visibleItems.length, offboardingPage)
  const pageOffboardings = visibleItems.slice(offboardingRange.start, offboardingRange.end)
  const taskRange = pageWindow(visibleTasks.length, taskPage)
  const pageTasks = visibleTasks.slice(taskRange.start, taskRange.end)
  const changeOffboardingPage = useCallback((next: number) => { setOffboardingPage(next) }, [])
  const changeTaskPage = useCallback((next: number) => { setTaskPage(next) }, [])
  const resetPages = (): void => { setOffboardingPage(1); setTaskPage(1) }

  return <HrDerivedFrame title="离职交接与权限回收" state={state} reload={reload}
    description="按离职单汇总权限回收、结算状态与交接任务；补偿与结算金额不由本视图计算，办理以后台流程为准。">
    {model.items.length === 0 ? <p className={css.message}>暂无可展示的离职单。</p> : <>
      <div className={css.statGrid}>
        <div className={css.stat}><span>离职单</span><strong>{model.summary.total}</strong><small>未关闭 {model.summary.active} 条</small></div>
        <div className={css.stat}><span>权限待回收</span><strong>{model.summary.permissionPending}</strong><small>字段状态为待回收</small></div>
        <div className={css.stat}><span>结算待完成</span><strong>{model.summary.settlementPending}</strong><small>字段状态为待结算</small></div>
        <div className={css.stat}><span>超期交接任务</span><strong>{model.summary.overdueTasks}</strong><small>已过截止日期且未完成</small></div>
      </div>
      {(model.summary.permissionPending > 0 || model.summary.overdueTasks > 0) && <p className={css.alert}>
        存在权限待回收或超期未完成交接任务；请在后台按实际办理进度处理，系统不自动关闭离职单。
      </p>}
      <section className={css.panel} aria-label="离职单办理状态">
        <div className={css.toolbar}>
          <label>搜索<input type="search" aria-label="搜索离职交接" placeholder="按员工、离职单号或任务搜索"
            value={query} onChange={(event) => { setQuery(event.target.value); resetPages() }} /></label>
          <button type="button" className={css.actionButton} aria-pressed={filter === 'all'}
            onClick={() => { setFilter('all'); resetPages() }}>全部 {model.summary.total}</button>
          <button type="button" className={css.actionButton} aria-pressed={filter === 'open'}
            onClick={() => { setFilter('open'); resetPages() }}>未关闭 {model.summary.active}</button>
          <button type="button" className={css.actionButton} aria-pressed={filter === 'permission'}
            onClick={() => { setFilter('permission'); resetPages() }}>权限待回收 {model.summary.permissionPending}</button>
          <button type="button" className={css.actionButton} aria-pressed={filter === 'settlement'}
            onClick={() => { setFilter('settlement'); resetPages() }}>结算待完成 {model.summary.settlementPending}</button>
          <button type="button" className={css.actionButton} aria-pressed={filter === 'overdue'}
            onClick={() => { setFilter('overdue'); resetPages() }}>有超期交接 {model.summary.overdueTasks}</button>
          <span className={css.hint}>共 {visibleItems.length} / {model.items.length} 条</span>
        </div>
        {visibleItems.length === 0 ? <p className={css.hint}>没有匹配的离职单。</p> : <>
          <div className={css.tableWrap}><table className={css.table}>
            <thead><tr>
              <th>员工</th><th>离职单号</th><th>最后工作日</th><th>状态</th><th>权限回收</th><th>离职结算</th><th>交接任务</th>
              {openRecord !== undefined && <th>操作</th>}
            </tr></thead>
            <tbody>{pageOffboardings.map(item => <tr key={item.id}>
              <td>{item.employee}</td>
              <td>{item.offboardingNo}</td>
              <td>{dateOnly(item.row.last_work_date) ?? '—'}</td>
              <td>{item.statusLabel}</td>
              <td>{item.permissionLabel === undefined ? <span className={css.cellMuted}>未填写</span>
                : <span className={css.tag} data-tone={item.permission === 'COMPLETED' ? 'accent' : 'danger'}>{item.permissionLabel}</span>}</td>
              <td>{item.settlementLabel === undefined ? <span className={css.cellMuted}>未填写</span>
                : <span className={css.tag} data-tone={item.settlement === 'COMPLETED' ? 'accent' : 'warn'}>{item.settlementLabel}</span>}</td>
              <td><div className={css.cellStack}><span>{item.tasks.length === 0 ? '未创建' : `完成 ${item.done} / ${item.tasks.length}`}</span>
                {item.overdue > 0 && <span><span className={css.tag} data-tone="danger">逾期 {item.overdue}</span></span>}</div></td>
              {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                onClick={() => { openRecord('offboardings', item.keyword) }}>查看单据</button></td>}
            </tr>)}</tbody>
          </table></div>
          <ListPagination page={offboardingRange.page} pageCount={offboardingRange.pageCount}
            onPage={changeOffboardingPage} ariaLabel="离职单办理分页" />
        </>}
      </section>
      <section className={css.panel} aria-label="待完成交接任务">
        <div className={css.toolbar}><strong>待完成交接任务</strong>
          <span className={css.hint}>共 {visibleTasks.length} / {model.openTasks.length} 条</span></div>
        {visibleTasks.length === 0 ? <p className={css.hint}>当前范围内没有匹配的待完成交接任务。</p> : <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead><tr>
                <th>任务</th><th>离职单</th><th>负责人</th><th>截止日期</th><th>状态</th><th>逾期</th>
                {openRecord !== undefined && <th>操作</th>}
              </tr></thead>
              <tbody>{pageTasks.map(task => <tr key={task.key}>
                <td>{task.type}</td><td>{task.employee} · {task.offboarding}</td><td>{task.owner ?? '未指定'}</td>
                <td>{task.due ?? '—'}</td><td>{task.statusLabel}</td>
                <td>{task.remaining !== undefined && task.remaining < 0
                  ? <span className={css.tag} data-tone="danger">逾期 {-task.remaining} 天</span> : task.remaining === 0 ? '今天' : task.remaining === undefined ? '—' : `${task.remaining} 天`}</td>
                {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                  onClick={() => { openRecord('offboarding-tasks', task.keyword) }}>查看单据</button></td>}
              </tr>)}</tbody>
            </table>
          </div>
          <ListPagination page={taskRange.page} pageCount={taskRange.pageCount}
            onPage={changeTaskPage} ariaLabel="待完成交接任务分页" />
        </>}
        {model.unlinked.length > 0 && <p className={css.hint}>另有 {model.unlinked.length} 条交接任务未关联到当前可见离职单。</p>}
      </section>
    </>}
  </HrDerivedFrame>
}
