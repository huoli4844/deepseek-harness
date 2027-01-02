/**
 * 工作日历的日报/周报详情与编辑弹窗：展示已提交内容，并支持新建草稿或提交。
 *
 * 数据读写由报告数据源负责；弹窗只持有表单与请求状态，失败保留输入并显示可读错误。
 */
import { useCallback, useEffect, useState } from 'react'
import { WorkbenchModal, type DailyReportDraft } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import {
  createLiveWorkCalendarReportEditorSource,
  type DailyReportRecord,
  type WeeklyReportDraft,
  type WeeklyReportRecord,
  type WorkCalendarReportEditorSource,
} from '../work-calendar-report-editor-source.ts'
import css from '../public-center.module.css'

/** 弹窗目标：指定日期日报或指定自然周周报。 */
export type WorkReportTarget =
  | { readonly kind: 'daily'; readonly date: string }
  | { readonly kind: 'weekly'; readonly weekStart: string }

const EMPTY_DAILY: DailyReportDraft = {
  completed_work: '', in_progress_work: '', planned_work: '', issues_and_risks: '', need_support: '',
}
const EMPTY_WEEKLY: WeeklyReportDraft = {
  progress_summary: '', completed_work: '', planned_work: '', issues_and_risks: '', need_support: '',
}
const DAILY_FIELDS: readonly { readonly key: keyof DailyReportDraft; readonly label: string }[] = [
  { key: 'completed_work', label: '今日完成' }, { key: 'in_progress_work', label: '进行中工作' },
  { key: 'planned_work', label: '明日计划' }, { key: 'issues_and_risks', label: '问题与风险' },
  { key: 'need_support', label: '需要支持' },
]
const WEEKLY_FIELDS: readonly { readonly key: keyof WeeklyReportDraft; readonly label: string }[] = [
  { key: 'progress_summary', label: '进展摘要' }, { key: 'completed_work', label: '已完成工作' },
  { key: 'planned_work', label: '计划工作' }, { key: 'issues_and_risks', label: '问题与风险' },
  { key: 'need_support', label: '需要支持' },
]

function pickDaily(record: DailyReportRecord): DailyReportDraft {
  return {
    completed_work: record.completed_work, in_progress_work: record.in_progress_work,
    planned_work: record.planned_work, issues_and_risks: record.issues_and_risks, need_support: record.need_support,
  }
}

function pickWeekly(record: WeeklyReportRecord): WeeklyReportDraft {
  return { ...record.draft }
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

function formatTime(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return value
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short' }).format(new Date(timestamp))
}

function errorText(error: unknown): string {
  const status = typeof error === 'object' && error !== null && 'status' in error ? Number(error.status) : undefined
  if (status === 401 || status === 403) return '登录状态已失效或当前账号无权限，请重新登录后重试。'
  if (status === 409) return '报告已提交或版本已变化，请关闭后刷新日历再试。'
  if (status === 429) return '操作过于频繁，请稍后再试。'
  return '保存失败，请稍后重试。'
}

/**
 * 渲染日报/周报查看与编辑弹窗。
 * @param props - 目标报告、数据源、保存回调与关闭回调。
 * @returns 弹窗元素。
 */
export function WorkReportModal({ target, editorSource, onClose, onSaved }: {
  readonly target: WorkReportTarget | undefined
  readonly editorSource?: WorkCalendarReportEditorSource | undefined
  readonly onClose: () => void
  readonly onSaved: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [daily, setDaily] = useState<DailyReportRecord | null | undefined>(undefined)
  const [weekly, setWeekly] = useState<WeeklyReportRecord | null | undefined>(undefined)
  const [dailyDraft, setDailyDraft] = useState<DailyReportDraft>(EMPTY_DAILY)
  const [weeklyDraft, setWeeklyDraft] = useState<WeeklyReportDraft>(EMPTY_WEEKLY)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const close = useCallback((): void => { if (!saving) onClose() }, [onClose, saving])
  const targetKey = target === undefined ? '' : target.kind === 'daily' ? `daily:${target.date}` : `weekly:${target.weekStart}`
  useEffect(() => {
    if (target === undefined) return
    const controller = new AbortController()
    const source = editorSource ?? createLiveWorkCalendarReportEditorSource()
    setLoading(true)
    setLoadError('')
    setSaveError('')
    setDaily(undefined)
    setWeekly(undefined)
    if (target.kind === 'daily') {
      void source.loadDaily(target.date, controller.signal).then((record) => {
        if (controller.signal.aborted) return
        setDaily(record)
        setDailyDraft(record === null ? EMPTY_DAILY : pickDaily(record))
        setLoading(false)
      }, () => {
        if (controller.signal.aborted) return
        setLoadError('日报内容读取失败，请稍后重试。')
        setLoading(false)
      })
    } else {
      void source.loadWeekly(target.weekStart, controller.signal).then((record) => {
        if (controller.signal.aborted) return
        setWeekly(record)
        setWeeklyDraft(record === null ? EMPTY_WEEKLY : pickWeekly(record))
        setLoading(false)
      }, () => {
        if (controller.signal.aborted) return
        setLoadError('周报内容读取失败，请稍后重试。')
        setLoading(false)
      })
    }
    return () => { controller.abort() }
  }, [targetKey, editorSource])
  if (target === undefined) return null
  const isDaily = target.kind === 'daily'
  const record = isDaily ? daily : weekly
  const readOnly = record !== undefined && record !== null && record.status === 'submitted'
  const status = record === undefined ? undefined : record === null ? '未提交' : record.status === 'submitted' ? '已提交' : '草稿'
  const submittedAt = isDaily ? daily?.submitted_at : weekly?.submittedAt
  const weekStart = isDaily || weekly === null || weekly === undefined ? target.kind === 'weekly' ? target.weekStart : '' : weekly.periodStart || target.weekStart
  const weekEnd = isDaily ? '' : weekly === null || weekly === undefined ? addDays(target.weekStart, 6) : weekly.periodEnd || addDays(target.weekStart, 6)
  const title = isDaily ? `日报 · ${target.date}` : `周报 · ${weekStart} 至 ${weekEnd}`
  const save = async (nextStatus: 'draft' | 'submitted'): Promise<void> => {
    if (saving || loading || readOnly) return
    setSaving(true)
    setSaveError('')
    try {
      const source = editorSource ?? createLiveWorkCalendarReportEditorSource()
      const signal = new AbortController().signal
      if (target.kind === 'daily') {
        await source.saveDaily(target.date, daily ?? null, dailyDraft, nextStatus, signal)
      } else {
        await source.saveWeekly(target.weekStart, weeklyDraft, nextStatus, signal)
      }
      onSaved()
      onClose()
    } catch (error) {
      setSaveError(errorText(error))
    } finally {
      setSaving(false)
    }
  }
  const renderReadOnly = () => {
    const entries = isDaily
      ? daily === null || daily === undefined ? [] : DAILY_FIELDS.map(field => ({ label: field.label, text: daily[field.key] }))
      : weekly === null || weekly === undefined ? [] : WEEKLY_FIELDS.map(field => ({ label: field.label, text: weekly.draft[field.key] }))
    return (
      <div className={css.reportForm}>
        {entries.map(entry => (
          <div key={entry.label} className={css.reportField}>
            <span>{entry.label}</span>
            <p className={css.reportFieldText}>{entry.text.trim() === '' ? '— — —' : entry.text}</p>
          </div>
        ))}
        {entries.length === 0 && <p className={css.myWorkEmpty}>暂无正文内容</p>}
        <div className={css.reportActions}>
          <button type="button" data-primary="true" onClick={close}>关闭</button>
        </div>
      </div>
    )
  }
  const renderEditor = () => isDaily
    ? (
      <div className={css.reportForm}>
        {DAILY_FIELDS.map(field => (
          <label key={field.key} className={css.reportField}>
            <span>{field.label}</span>
            <textarea rows={3} value={dailyDraft[field.key]} disabled={saving}
              onChange={(event) => {
                const value = event.currentTarget.value
                setDailyDraft(previous => ({ ...previous, [field.key]: value }))
              }} />
          </label>
        ))}
        {renderActions('提交日报')}
      </div>
    )
    : (
      <div className={css.reportForm}>
        {WEEKLY_FIELDS.map(field => (
          <label key={field.key} className={css.reportField}>
            <span>{field.label}</span>
            <textarea rows={3} value={weeklyDraft[field.key]} disabled={saving}
              onChange={(event) => {
                const value = event.currentTarget.value
                setWeeklyDraft(previous => ({ ...previous, [field.key]: value }))
              }} />
          </label>
        ))}
        {renderActions('提交周报')}
      </div>
    )
  const renderActions = (submitLabel: string) => (
    <>
      {saveError !== '' && <p className={css.calendarError} role="alert">{saveError}</p>}
      <div className={css.reportActions}>
        <button type="button" disabled={saving} onClick={close}>关闭</button>
        <button type="button" disabled={saving} onClick={() => { void save('draft') }}>
          {saving ? '正在保存…' : '保存草稿'}
        </button>
        <button type="button" data-primary="true" disabled={saving} onClick={() => { void save('submitted') }}>
          {saving ? '正在保存…' : submitLabel}
        </button>
      </div>
    </>
  )
  return (
    <WorkbenchModal open title={title} closeLabel="关闭" onClose={close} maxWidth={720}>
      <div className={css.reportForm}>
        <div className={css.reportFormMeta}>
          <span>状态：{status ?? '读取中…'}</span>
          {submittedAt !== undefined && <span>提交时间：{formatTime(submittedAt)}</span>}
          {loadError !== '' && <span role="alert">{loadError}</span>}
        </div>
        {loading
          ? <p className={css.myWorkEmpty}>正在读取报告内容…</p>
          : loadError !== ''
            ? <div className={css.reportActions}><button type="button" onClick={close}>关闭</button></div>
            : readOnly ? renderReadOnly() : renderEditor()}
      </div>
    </WorkbenchModal>
  )
}
