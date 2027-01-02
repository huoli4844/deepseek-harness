/**
 * 工作日历：个人日程月视图与工作台截止事项聚合展示。
 *
 * 个人日程沿用平台共享日历读写能力，风险、任务与里程碑只读展示；办理请回到来源工作台。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarItemForm,
  calendarToday,
  isoOf,
  useCalendarItems,
  workbenchChinese,
  type MyWorkContributionEntry,
  type WorkbenchT,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkViewModel } from '../my-work-viewmodel.ts'
import type { MyWorkContributionLoader } from '../my-work-contribution-loader.ts'
import { buildCalendarEntries, type CalendarEntry } from '../work-calendar-entries.ts'
import {
  createLiveWorkCalendarReportSource,
  type CalendarReportStatus,
  type WorkCalendarReportSource,
  type WorkCalendarReportState,
} from '../work-calendar-report-source.ts'
import type { WorkCalendarReportEditorSource } from '../work-calendar-report-editor-source.ts'
import { useCalendarTodos } from '../work-calendar-todos.ts'
import { holidayKindOf, isWorkday, type HolidaySource } from '../work-calendar-holidays.ts'
import { useWorkCalendarHolidays } from '../use-work-calendar-holidays.ts'
import { CalendarPeriodPicker, type CalendarPeriodPickerKind } from './CalendarPeriodPicker.tsx'
import { CalendarToolbar } from './CalendarToolbar.tsx'
import { WorkCalendarGrid } from './WorkCalendarGrid.tsx'
import { WorkReportModal, type WorkReportTarget } from './WorkReportModal.tsx'
import css from '../public-center.module.css'

const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))

function monthCells(anchor: Date): readonly { readonly iso: string; readonly day: number; readonly inMonth: boolean }[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(first)
  start.setDate(start.getDate() - offset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    return { iso: isoOf(date), day: date.getDate(), inMonth: date.getMonth() === anchor.getMonth() }
  })
}

/** 计算日期所在自然周的周一。 */
function mondayOf(iso: string): string {
  const value = new Date(`${iso}T00:00:00Z`)
  const weekday = value.getUTCDay() || 7
  value.setUTCDate(value.getUTCDate() - (weekday - 1))
  return value.toISOString().slice(0, 10)
}

function reportLabel(status: CalendarReportStatus): string {
  return status === 'submitted' ? '已提交' : status === 'draft' ? '草稿' : '未提交'
}

/**
 * 渲染工作日历页签。
 * @param props - 我的工作视图模型，用于聚合工作台截止事项。
 * @returns 工作日历元素。
 */
export function WorkCalendar({
  model, contributions = [], contributionLoader, onOpenPanel, reportSource, editorSource, holidaySource, showWorkbench = true,
}: {
  readonly model: MyWorkViewModel
  readonly contributions?: readonly MyWorkContributionEntry[] | undefined
  readonly contributionLoader?: MyWorkContributionLoader | undefined
  readonly onOpenPanel?: ((panelId: string) => boolean) | undefined
  readonly reportSource?: WorkCalendarReportSource | undefined
  readonly editorSource?: WorkCalendarReportEditorSource | undefined
  readonly holidaySource?: HolidaySource | undefined
  /** 经营工作台未启用时不把其风险、任务与里程碑加入日历。 */
  readonly showWorkbench?: boolean | undefined
}) {
  const [reportTarget, setReportTarget] = useState<WorkReportTarget | undefined>(undefined)
  const [reportReload, setReportReload] = useState(0)
  const today = useMemo(() => calendarToday(), [])
  const todayIso = isoOf(today)
  const [anchor, setAnchor] = useState<Date>(() => calendarToday())
  const [periodPicker, setPeriodPicker] = useState<CalendarPeriodPickerKind | undefined>(undefined)
  const [selectedIso, setSelectedIso] = useState(todayIso)
  const {
    allItems, calendars, loading, busy, uncertain, error, notice, form, draft, setDraft,
    openAdd, openEdit, closeForm, saveItem, removeItem,
  } = useCalendarItems()
  const { entries: todoEntries, loading: todosLoading } = useCalendarTodos(contributions, contributionLoader)
  const entries = useMemo(
    () => [...buildCalendarEntries(model, allItems, showWorkbench), ...todoEntries.map(entry => ({ ...entry, personal: undefined }))],
    [model, allItems, todoEntries, showWorkbench],
  )
  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>()
    for (const entry of entries) {
      const list = map.get(entry.date) ?? []
      list.push(entry)
      map.set(entry.date, list)
    }
    for (const list of map.values()) {
      list.sort((first, second) => first.time.localeCompare(second.time) || first.title.localeCompare(second.title))
    }
    return map
  }, [entries])
  const cells = useMemo(() => monthCells(anchor), [anchor])
  const holidayYears = useMemo(
    () => [...new Set(cells.map(cell => Number(cell.iso.slice(0, 4))))].filter(Number.isInteger).sort(),
    [cells],
  )
  const holidays = useWorkCalendarHolidays(holidayYears, holidaySource)
  const holidayKind = useCallback((iso: string) => holidayKindOf(holidays, iso), [holidays])
  const months = useMemo(() => [...new Set(cells.map(cell => cell.iso.slice(0, 7)))].sort(), [cells])
  const weekStarts = useMemo(() => [...new Set(cells.map(cell => mondayOf(cell.iso)))].sort(), [cells])
  const currentWeekStart = mondayOf(todayIso)
  const [reportState, setReportState] = useState<WorkCalendarReportState>({ days: {}, months: [], weeks: {} })
  const [reportLoading, setReportLoading] = useState(false)
  const [reportError, setReportError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const runner = reportSource ?? createLiveWorkCalendarReportSource()
    setReportLoading(true)
    setReportError('')
    void runner.load(months, weekStarts, controller.signal).then((state) => {
      if (controller.signal.aborted) return
      setReportState(state)
      setReportLoading(false)
    }, () => {
      if (controller.signal.aborted) return
      setReportError('日报或周报提交状态读取失败，请稍后切换月份重试')
      setReportLoading(false)
    })
    return () => { controller.abort() }
  }, [months, weekStarts, reportSource, reportReload])
  const dailyStatus = useCallback((iso: string): CalendarReportStatus | undefined => {
    if (iso > todayIso || !reportState.months.includes(iso.slice(0, 7))) return undefined
    const existing = reportState.days[iso]
    // 节假日与周末不提示填写日报；仅已有草稿或提交记录时保留徽标以便查看。
    if (!isWorkday(holidays, iso)) return existing
    return existing ?? 'missing'
  }, [reportState, todayIso, holidays])
  const weeklyStatus = useCallback((iso: string): CalendarReportStatus | undefined => {
    if (mondayOf(iso) !== iso || iso > currentWeekStart) return undefined
    return reportState.weeks[iso]
  }, [reportState, currentWeekStart])
  const selectedEntries = byDate.get(selectedIso) ?? []
  const selectedIsWorkday = isWorkday(holidays, selectedIso)
  const selectedDaily = selectedIso > todayIso
    ? undefined
    : reportState.months.includes(selectedIso.slice(0, 7))
      ? reportState.days[selectedIso] ?? 'missing' : undefined
  const selectedWeekStart = mondayOf(selectedIso)
  const selectedWeekly = selectedWeekStart > currentWeekStart ? undefined : reportState.weeks[selectedWeekStart]
  const previousMonth = useCallback(() => {
    setAnchor(current => new Date(current.getFullYear(), current.getMonth() - 1, 1))
  }, [])
  const nextMonth = useCallback(() => {
    setAnchor(current => new Date(current.getFullYear(), current.getMonth() + 1, 1))
  }, [])
  const openYearPicker = useCallback(() => { setPeriodPicker('year') }, [])
  const openMonthPicker = useCallback(() => { setPeriodPicker('month') }, [])
  const openAddSchedule = useCallback(() => { openAdd(selectedIso) }, [openAdd, selectedIso])
  const goToday = useCallback(() => {
    const now = calendarToday()
    setAnchor(now)
    setSelectedIso(isoOf(now))
  }, [])
  const selectYear = useCallback((year: number) => {
    setAnchor(current => new Date(year, current.getMonth(), 1))
    setPeriodPicker(undefined)
  }, [])
  const selectMonth = useCallback((month: number) => {
    setAnchor(current => new Date(current.getFullYear(), month - 1, 1))
    setPeriodPicker(undefined)
  }, [])
  const closePeriodPicker = useCallback(() => { setPeriodPicker(undefined) }, [])
  const closeReport = useCallback(() => { setReportTarget(undefined) }, [])
  const savedReport = useCallback(() => { setReportReload(value => value + 1) }, [])
  const openDailyReport = useCallback((iso: string) => {
    setSelectedIso(iso)
    setReportTarget({ kind: 'daily', date: iso })
  }, [])
  const openWeeklyReport = useCallback((weekStart: string) => {
    setSelectedIso(weekStart)
    setReportTarget({ kind: 'weekly', weekStart })
  }, [])
  return (
    <div className={css.workCalendar}>
      <CalendarToolbar
        year={anchor.getFullYear()} month={anchor.getMonth() + 1}
        onPreviousMonth={previousMonth} onNextMonth={nextMonth}
        onOpenYearPicker={openYearPicker} onOpenMonthPicker={openMonthPicker}
        onToday={goToday} onAddSchedule={openAddSchedule} />
      {loading && <p className={css.calendarNotice} role="status">正在加载个人日程…</p>}
      {todosLoading && <p className={css.calendarNotice} role="status">正在读取待办…</p>}
      {reportLoading && <p className={css.calendarNotice} role="status">正在读取日报与周报提交状态…</p>}
      {reportError !== '' && <p className={css.calendarError} role="alert">{reportError}</p>}
      {error !== '' && form === undefined && <p className={css.calendarError} role="alert">{error}</p>}
      {notice !== '' && <p className={css.calendarNotice} role="status">{notice}</p>}
      <div className={css.calendarLayout}>
        <WorkCalendarGrid
          year={anchor.getFullYear()} month={anchor.getMonth() + 1} cells={cells}
          todayIso={todayIso} selectedIso={selectedIso} entriesByDate={byDate}
          dailyStatus={dailyStatus} weeklyStatus={weeklyStatus} holidayKind={holidayKind}
          onSelectDate={setSelectedIso} onOpenDaily={openDailyReport} onOpenWeekly={openWeeklyReport} />
        <aside className={css.calendarSide} aria-label="当日日程">
          <header className={css.calendarSideHead}>
            <h3>{selectedIso}</h3>
            <span>{selectedEntries.length} 项</span>
          </header>
          <div className={css.calendarReportSummary}>
            <button type="button" className={css.calendarReportAction}
              data-report={selectedDaily ?? 'unknown'} aria-label={`日报 ${selectedIso}`}
              onClick={() => { setReportTarget({ kind: 'daily', date: selectedIso }) }}>
              <span>日报</span>
              <strong>{selectedIso > todayIso ? '未到填写日期'
                : selectedDaily === undefined ? (reportLoading ? '读取中…' : '状态待确认')
                  : selectedDaily === 'missing' && !selectedIsWorkday ? '选填' : reportLabel(selectedDaily)}</strong>
              <small>{selectedDaily === 'submitted' ? '查看内容'
                : selectedDaily === 'draft' ? '查看 / 编辑' : '新建日报'}</small>
            </button>
            <button type="button" className={css.calendarReportAction}
              data-report={selectedWeekly ?? 'unknown'} aria-label={`周报 ${selectedWeekStart}`}
              onClick={() => { setReportTarget({ kind: 'weekly', weekStart: selectedWeekStart }) }}>
              <span>周报</span>
              <strong>{selectedWeekStart > currentWeekStart ? '未到提交时间'
                : selectedWeekly === undefined ? (reportLoading ? '读取中…' : '状态待确认') : reportLabel(selectedWeekly)}</strong>
              <small>{selectedWeekly === 'submitted' ? '查看内容'
                : selectedWeekly === 'draft' ? '查看 / 编辑' : '新建周报'}</small>
            </button>
          </div>
          {selectedEntries.length === 0
            ? <p className={css.myWorkEmpty}>当日暂无日程或截止事项</p>
            : (
              <ul className={css.calendarDayList}>
                {selectedEntries.map((entry) => {
                  const personal = entry.personal
                  const content = <>
                    <span className={css.calendarDayTime}>{entry.time}</span>
                    <span className={css.calendarDayMain}>
                      <strong>{entry.title}</strong>
                      <small>{entry.kindLabel}{entry.detail === undefined ? '' : ` · ${entry.detail}`}</small>
                    </span>
                  </>
                  return (
                    <li key={entry.key}>
                      {personal === undefined
                        ? entry.panelId !== undefined && onOpenPanel !== undefined
                          ? (
                            <button type="button" className={css.calendarDayRow} data-tone={entry.tone}
                              onClick={() => { onOpenPanel(entry.panelId ?? '') }}>
                              {content}
                            </button>
                          )
                          : <div className={css.calendarDayRow} data-tone={entry.tone}>{content}</div>
                        : (
                          <button type="button" className={css.calendarDayRow} data-tone={entry.tone}
                            onClick={() => { openEdit(personal) }}>
                            {content}
                          </button>
                        )}
                    </li>
                  )
                })}
              </ul>
            )}
          <p className={css.calendarHint}>个人日程可在此新增或编辑；待办与里程碑截止来自待办汇总和各工作台，点击待办可进入对应工作台办理。</p>
        </aside>
      </div>
      <CalendarItemForm
        t={t} form={form} draft={draft} setDraft={setDraft} calendars={calendars} busy={busy}
        uncertain={uncertain} error={error} onSave={saveItem} onRemove={removeItem} onClose={closeForm} />
      <WorkReportModal target={reportTarget} editorSource={editorSource}
        onClose={closeReport} onSaved={savedReport} />
      <CalendarPeriodPicker kind={periodPicker} year={anchor.getFullYear()} month={anchor.getMonth() + 1}
        onSelectYear={selectYear} onSelectMonth={selectMonth} onClose={closePeriodPicker} />
    </div>
  )
}
