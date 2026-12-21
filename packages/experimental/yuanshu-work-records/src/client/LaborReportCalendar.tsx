/** 工时填报视图：按月查询本人历史工时，按日汇总并支持同日多项目新增、编辑与删除。 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import {
  type LaborMonthData, type LaborRecord, type WorkbenchT,
  beijingDate, deleteLabor, laborTypes, listLaborMonth, moveMonth, readCurrentEmployeeId,
  registrationStyles as css, registrationWriteError,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ReportOverview } from './ReportOverview.tsx'
import { LaborReportEditor, type LaborEditorInitial } from './LaborReportEditor.tsx'
import {
  type LaborLoadState, formatLaborHours, groupLaborRecords, laborMonthLabel, laborMonthRange, laborReportStats, sortLaborRecords,
} from './labor-report-viewmodel.ts'
import laborCss from './labor-report.module.css'

function statusText(status: string, t: WorkbenchT): string {
  if (status === 'draft') return t('registration.draft')
  if (status === 'submitted') return t('registration.submitted')
  if (status === 'approved') return t('registration.approved')
  if (status === 'rejected') return t('registration.rejected')
  return status
}

function workTypeText(value: string, t: WorkbenchT): string {
  return (laborTypes as readonly string[]).includes(value) ? t(`labor.${value as typeof laborTypes[number]}`) : value
}

/** 工时填报月视图。 */
export function LaborReportCalendar({ t, month, date, onMonth, modeSwitcher }: {
  readonly t: WorkbenchT
  readonly month: string
  readonly date: string
  readonly onMonth: (month: string) => void
  readonly onDate?: (date: string) => void
  readonly modeSwitcher?: ReactNode
}) {
  const today = beijingDate()
  const [data, setData] = useState<LaborMonthData>()
  const [state, setState] = useState<LaborLoadState>('loading')
  const [attempt, setAttempt] = useState(0)
  const [projectFilter, setProjectFilter] = useState('')
  const [editor, setEditor] = useState<LaborEditorInitial>()
  const [notice, setNotice] = useState<{ readonly text: string; readonly error: boolean }>()
  const [busy, setBusy] = useState(false)
  const [deleteId, setDeleteId] = useState<number>()
  const employeeRef = useRef<number>(undefined)
  const activeRef = useRef<AbortController>(undefined)
  useEffect(() => () => { activeRef.current?.abort() }, [])
  useEffect(() => { setEditor(undefined); setDeleteId(undefined); setNotice(undefined) }, [month])
  useEffect(() => {
    const range = laborMonthRange(month)
    if (range === undefined) { setState('error'); return }
    const controller = new AbortController()
    setState('loading')
    setData(undefined)
    setDeleteId(undefined)
    void (async () => {
      const employee = employeeRef.current ?? await readCurrentEmployeeId(controller.signal)
      employeeRef.current = employee
      const value = await listLaborMonth({ dateFrom: range.from, dateTo: range.to, userId: employee }, controller.signal)
      if (controller.signal.aborted) return
      if (value === undefined) throw new Error('Labor month unavailable')
      setData({ projects: value.projects, records: value.records.filter(record => record.user_id === employee) })
      setState('ready')
    })().catch((error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] 工时记录加载失败', error)
      setState('error')
    })
    return () => { controller.abort() }
  }, [month, attempt])
  const projects = data?.projects ?? []
  const projectCodeById = useMemo(() => new Map(projects.map(project => [project.id, project.code])), [projects])
  const projectById = useMemo(() => new Map(projects.map(project => [project.id, project])), [projects])
  const records = useMemo(() => sortLaborRecords(data?.records ?? [], projectFilter, projectCodeById),
    [data, projectFilter, projectCodeById])
  const groups = useMemo(() => groupLaborRecords(records), [records])
  const statCards = laborReportStats(state, records, laborMonthLabel(month, t), t)
  const defaultDate = date.startsWith(month) ? date : `${month}-01`
  const defaultProject = projectFilter || projects[0]?.code || ''
  const goCurrentMonth = useCallback(() => { onMonth(today.slice(0, 7)) }, [onMonth, today])
  const retryLoad = useCallback(() => { setAttempt(value => value + 1) }, [])
  const closeEditor = useCallback(() => { setEditor(undefined) }, [])
  const onSaved = useCallback(() => {
    setEditor(undefined)
    setNotice({ text: t('laborReport.saved'), error: false })
    setAttempt(value => value + 1)
  }, [t])
  const onPartialSave = useCallback(() => {
    setEditor(undefined)
    setNotice({ text: t('registration.writeError'), error: true })
    setAttempt(value => value + 1)
  }, [t])
  const openAdd = useCallback(() => {
    if (projects.length === 0) return
    setEditor({ mode: 'add', workDate: defaultDate, allocations: [
      { projectCode: defaultProject, hours: '', workType: 'direct', description: '' },
    ] })
    setNotice(undefined); setDeleteId(undefined)
  }, [defaultDate, defaultProject, projects])
  const openAddForDate = useCallback((workDate: string) => {
    if (projects.length === 0) return
    setEditor({ mode: 'add', workDate, allocations: [
      { projectCode: defaultProject, hours: '', workType: 'direct', description: '' },
    ] })
    setNotice(undefined); setDeleteId(undefined)
  }, [defaultProject, projects])
  const openEdit = useCallback((record: LaborRecord) => {
    const project = projectById.get(record.project_id)
    if (project === undefined) return
    setEditor({ mode: 'edit', workDate: record.work_date ?? defaultDate, allocations: [{
      recordId: record.id, projectCode: project.code, hours: record.hours,
      workType: record.work_type || 'direct', description: record.description,
    }] })
    setNotice(undefined); setDeleteId(undefined)
  }, [defaultDate, projectById])
  const removeRecord = (record: LaborRecord): void => {
    if (busy) return
    const project = projectById.get(record.project_id)
    if (project === undefined) { setNotice({ text: t('laborReport.unknownProject'), error: true }); return }
    const controller = new AbortController()
    activeRef.current = controller
    setBusy(true); setNotice(undefined)
    void deleteLabor(project.code, record.id, controller.signal).then(() => {
      if (controller.signal.aborted) return
      setDeleteId(undefined)
      if (editor?.allocations[0]?.recordId === record.id) setEditor(undefined)
      setNotice({ text: t('laborReport.deleted'), error: false })
      setAttempt(value => value + 1)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setNotice({ text: t(registrationWriteError(error)), error: true })
    }).finally(() => {
      if (controller.signal.aborted) return
      activeRef.current = undefined
      setBusy(false)
    })
  }
  return <div className={`${css.screen} ${css.weeklyScreen}`}>
    <ReportOverview eyebrow={t('reportCalendar.eyebrow')} title={t('laborReport.title')}
      modeSwitcher={modeSwitcher} stats={statCards} />
    <div className={css.weeklyToolbar}>
      <div className={css.weeklyWeekBar}>
        <button type="button" className={css.weeklyNavArrow} aria-label={t('labor.previousMonth')}
          onClick={() => { onMonth(moveMonth(month, -1)) }}>‹</button>
        <span className={css.weeklyMonthLabel}>{laborMonthLabel(month, t)}</span>
        <button type="button" className={css.weeklyNavArrow} aria-label={t('labor.nextMonth')}
          onClick={() => { onMonth(moveMonth(month, 1)) }}>›</button>
      </div>
      <div className={laborCss.toolbarActions}>
        <label className={laborCss.inlineField}>{t('laborReport.queryMonth')}
          <input type="month" className={laborCss.monthInput} value={month} onChange={(event) => {
            if (/^\d{4}-\d{2}$/u.test(event.target.value)) onMonth(event.target.value)
          }} aria-label={t('laborReport.monthPicker')} />
        </label>
        <label className={laborCss.inlineField}>{t('laborReport.projectFilter')}
          <select value={projectFilter} onChange={(event) => { setProjectFilter(event.target.value) }}>
            <option value="">{t('laborReport.allProjects')}</option>
            {projects.map(project => <option key={project.code} value={project.code}>{project.code} {project.name}</option>)}
          </select>
        </label>
        <Button size="sm" variant="outline" onClick={goCurrentMonth}>{t('laborReport.currentMonth')}</Button>
        <Button size="sm" variant="primary" disabled={busy || state !== 'ready' || projects.length === 0}
          onClick={openAdd}>{t('labor.add')}</Button>
      </div>
    </div>
    {notice !== undefined && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? laborCss.alert : laborCss.notice}>{notice.text}</p>}
    {editor !== undefined && <LaborReportEditor t={t} projects={projects} initial={editor}
      onCancel={closeEditor} onSaved={onSaved} onPartialSave={onPartialSave} />}
    <section className={laborCss.listCard} aria-label={t('laborReport.recordsTitle')}>
      <header className={laborCss.listHead}><h2>{t('laborReport.recordsTitle')}</h2><span>{laborMonthLabel(month, t)}</span></header>
      {state === 'loading' && <p className={laborCss.state} role="status">{t('registration.loading')}</p>}
      {state === 'error' && <div className={laborCss.errorBox} role="alert">
        <span>{t('registration.loadError')}</span>
        <Button size="sm" variant="outline" onClick={retryLoad}>{t('registration.retry')}</Button>
      </div>}
      {state === 'ready' && groups.length === 0 && <p className={laborCss.state}>{t('laborReport.noRecords')}</p>}
      {state === 'ready' && groups.length > 0 && <div className={laborCss.tableWrap}>
        <table className={laborCss.table}>
          <thead><tr>
            <th>{t('labor.project')}</th><th>{t('labor.work_type')}</th><th>{t('labor.hours')}</th>
            <th>{t('labor.description')}</th><th>{t('registration.status')}</th><th>{t('registration.actions')}</th>
          </tr></thead>
          <tbody>{groups.map(group => <Fragment key={group.date || 'unknown'}>
            <tr className={laborCss.dayGroupRow}>
              <td colSpan={6}><div className={laborCss.dayGroup}>
                <div className={laborCss.dayTitle}>
                  <strong>{group.date || t('laborReport.unknownDate')}</strong>
                  <span>{t('laborReport.dayTotal', {
                    hours: group.totalHours.toFixed(2), projects: String(group.projectCount),
                  })}</span>
                </div>
                {group.date !== '' && <button type="button" className={laborCss.actionButton}
                  disabled={busy || projects.length === 0}
                  aria-label={`${t('laborReport.addSameDay')} ${group.date}`}
                  onClick={() => { openAddForDate(group.date) }}>{t('laborReport.addSameDay')}</button>}
              </div></td>
            </tr>
            {group.records.map((record) => {
              const project = projectById.get(record.project_id)
              const editing = editor?.mode === 'edit' && editor.allocations[0]?.recordId === record.id
              return <tr key={record.id} data-editing={editing}>
                <td>{project === undefined ? t('laborReport.unknownProject') : `${project.code} ${project.name}`}</td>
                <td>{workTypeText(record.work_type, t)}</td>
                <td className={laborCss.number}>{formatLaborHours(record.hours)} {t('labor.hourUnit')}</td>
                <td className={laborCss.description}>{record.description || '—'}</td>
                <td><span className={laborCss.status} data-status={record.status}>{statusText(record.status, t)}</span></td>
                <td><div className={laborCss.rowActions}>
                  <button type="button" className={laborCss.actionButton} disabled={busy || project === undefined}
                    aria-label={`${t('labor.edit')} ${record.work_date ?? record.id}`} onClick={() => { openEdit(record) }}>
                    {t('labor.edit')}
                  </button>
                  {deleteId === record.id ? <>
                    <button type="button" className={laborCss.dangerButton} disabled={busy}
                      onClick={() => { removeRecord(record) }}>{t('laborReport.deleteAction')}</button>
                    <button type="button" className={laborCss.actionButton} disabled={busy}
                      onClick={() => { setDeleteId(undefined) }}>{t('registration.cancel')}</button>
                  </> : <button type="button" className={`${laborCss.actionButton} ${laborCss.dangerText}`}
                    disabled={busy || project === undefined}
                    aria-label={`${t('labor.removeItem')} ${record.work_date ?? record.id}`} onClick={() => { setDeleteId(record.id) }}>
                    {t('labor.removeItem')}
                  </button>}
                </div></td>
              </tr>
            })}
          </Fragment>)}</tbody>
        </table>
      </div>}
    </section>
  </div>
}
