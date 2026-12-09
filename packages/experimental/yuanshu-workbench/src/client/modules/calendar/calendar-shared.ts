/** 个人日历容器状态：异步读取、人工保存删除与错误保留；不生成枚举或静默本地落库。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CalendarWriteUncertain, createCalendarEvent, deleteCalendarEvent, fetchCalendarEvents,
  fetchCalendars, hasLegacyCalendarItems, updateCalendarEvent } from './calendar-api.ts'
import { calendarItems, calendarPayload, emptyCalendarDraft, eventDraft } from './calendar-viewmodel.ts'
import type { CalendarDraft, CalendarEvent, CalendarItem, CalendarOption, FormState } from './calendar-model.ts'
export { isoOf, calendarToday } from './calendar-viewmodel.ts'
export type { CalendarDraft, CalendarItem, FormState } from './calendar-model.ts'

/** 页面加载及提交均绑定当前挂载生命周期，迟到结果不写入新页面。 */
export function useCalendarItems(range?: { readonly start: string; readonly end: string }) {
  const [legacyPresent] = useState(hasLegacyCalendarItems)
  const [events, setEvents] = useState<readonly CalendarEvent[]>([])
  const [calendars, setCalendars] = useState<readonly CalendarOption[]>([])
  const [form, setForm] = useState<FormState>()
  const [draft, setDraft] = useState<CalendarDraft>(emptyCalendarDraft)
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false)
  const [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const gate = useRef(false), lifetime = useRef<AbortController | undefined>(undefined)
  const start = range?.start, end = range?.end
  useEffect(() => {
    const controller = new AbortController(); lifetime.current = controller
    setLoading(true); setError(''); setEvents([]); setCalendars([]); setForm(undefined)
    void Promise.all([fetchCalendarEvents(controller.signal, start && end ? { start, end } : undefined),
      fetchCalendars(controller.signal)]).then(([items, options]) => {
      if (!controller.signal.aborted) { setEvents(items); setCalendars(options) }
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '日程读取失败')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => { controller.abort() }
  }, [start, end])
  const allItems = useMemo(() => calendarItems(events), [events])
  const openAdd = useCallback((date: string) => {
    if (gate.current) return
    const selected = calendars.find(row => row.isDefault) ?? calendars[0]
    setDraft({ ...emptyCalendarDraft(date), calendarId: selected ? String(selected.id) : '' })
    setError(''); setNotice(''); setUncertain(false); setForm({ kind: 'add', date })
  }, [calendars])
  const openEdit = useCallback((item: CalendarItem) => {
    if (gate.current) return
    setDraft(eventDraft(item.event)); setError(''); setNotice(''); setUncertain(false); setForm({ kind: 'edit', id: item.eventId })
  }, [])
  const closeForm = useCallback(() => { if (!gate.current) { setForm(undefined); setError('') } }, [])
  const requestDelete = useCallback(() => {
    if (!gate.current && form?.kind === 'edit') setForm({ kind: 'delete', id: form.id })
  }, [form])
  const commit = useCallback(async () => {
    const controller = lifetime.current
    if (!controller || controller.signal.aborted || gate.current || !form || uncertain) return
    const active = () => !controller.signal.aborted
    gate.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const payload = form.kind === 'delete' ? undefined : calendarPayload(draft)
      if (form.kind === 'delete') await deleteCalendarEvent(form.id, controller.signal)
      else if (payload && form.kind === 'edit') await updateCalendarEvent(form.id, payload, controller.signal)
      else if (payload) await createCalendarEvent(payload, controller.signal)
      controller.signal.throwIfAborted()
      setForm(undefined); setNotice(form.kind === 'delete' ? '日程已删除' : '日程已保存')
      if (form.kind !== 'add') setEvents(rows => rows.filter(row => row.id !== form.id))
      try {
        const rows = await fetchCalendarEvents(controller.signal, start && end ? { start, end } : undefined)
        if (active()) setEvents(rows)
      } catch { if (active()) setError('操作已成功，但列表更新失败，请重新进入日历查看') }
    } catch (reason) {
      if (active() && reason instanceof CalendarWriteUncertain) setUncertain(true)
      if (active()) setError(reason instanceof Error ? reason.message : '日程操作失败，请检查后重试')
    } finally { gate.current = false; if (active()) setBusy(false) }
  }, [draft, form, start, end, uncertain])
  const saveItem = useCallback(() => { void commit() }, [commit])
  return { allItems, legacyPresent, calendars, form, draft, setDraft, loading, busy, uncertain, error, notice,
    openAdd, openEdit, closeForm, saveItem, removeItem: requestDelete }
}
