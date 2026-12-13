/** 岗位日程概览：展示当前周及当天真实日程，与日历页复用后台编辑及确认流程。 */
import { useMemo } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { calendarToday, isoOf, useCalendarItems } from './calendar-shared.ts'
import { calendarItemSummary } from './calendar-viewmodel.ts'
import { CalendarItemForm } from './CalendarItemForm.tsx'
import css from './Calendar.module.css'

type WorkbenchT = PropsLocale<'yuanshu.workbench'>['t']

/** 状态首字母大写，拼出对应的圆点样式类名。 */
const dotClass = (status: string) => `dot${status.charAt(0).toUpperCase()}${status.slice(1)}`

/** 渲染岗位工作台上的本周与当天事项卡片。 */
export function CalendarOverview({ t }: { readonly t: WorkbenchT }) {
  const { allItems, legacyPresent, calendars, loading, busy, uncertain, error, notice, form, draft, setDraft,
    openAdd, openEdit, closeForm, saveItem, removeItem } = useCalendarItems()
  const todayIso = useMemo(() => isoOf(calendarToday()), [])

  /** 今天所在自然周的周一与周日。 */
  const weekStartIso = useMemo(() => {
    const date = new Date(`${todayIso}T00:00:00`)
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
    return isoOf(date)
  }, [todayIso])
  const weekEndIso = useMemo(() => {
    const date = new Date(`${weekStartIso}T00:00:00`)
    date.setDate(date.getDate() + 6)
    return isoOf(date)
  }, [weekStartIso])

  const weekItems = useMemo(() => allItems
    .filter(item => item.date >= weekStartIso && item.date <= weekEndIso)
    .sort((a, b) => a.date === b.date
      ? (a.time ?? '99:99').localeCompare(b.time ?? '99:99')
      : a.date.localeCompare(b.date)), [allItems, weekStartIso, weekEndIso])
  const dayItems = useMemo(() => allItems
    .filter(item => item.date === todayIso)
    .sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99')), [allItems, todayIso])

  return <>
    {loading && <p role="status">正在加载日程…</p>}
    {error && !form && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {legacyPresent && <p role="status">检测到旧版本地事项，原缓存已保留，未自动上传或合并到当前账号。</p>}
    <div className={css.overview}>
      <section className={css.asideCard} aria-label={t('calendar.weekTitle')}>
        <div className={css.asideHead}>
          <div>
            <small className={css.asideDate}>{weekStartIso} ~ {weekEndIso}</small>
            <h3>{t('calendar.weekTitle')}</h3>
          </div>
        </div>
        {weekItems.length === 0
          ? <div className={css.asideEmpty}>
            <span aria-hidden>◦ ◦ ◦</span>
            <p>{t('calendar.weekEmpty')}</p>
          </div>
          : <ul className={css.planList}>
            {weekItems.map(item => (
              <li key={item.id}>
                <button
                  type="button"
                  title={calendarItemSummary(item)}
                  className={`${css.planRow} ${item.status === 'completed' ? css.planDone : ''} ${item.readonly ? css.planReadonly : ''}`}
                  onClick={() => { openEdit(item) }}
                >
                  <span className={`${css.planDot} ${css[dotClass(item.status)] ?? ''}`} aria-hidden />
                  <small>{item.date.slice(5)}</small>
                  <small>{item.event.allDay ? '全天' : item.time}</small>
                  <span className={css.planTitleText}>{item.title}</span>
                </button>
              </li>
            ))}
          </ul>}
      </section>

      <section className={css.asideCard} aria-label={t('calendar.planTitle')}>
        <div className={css.asideHead}>
          <div>
            <small className={css.asideDate}>{todayIso}</small>
            <h3>{t('calendar.planTitle')}</h3>
          </div>
          <button
            type="button"
            className={css.asideAdd}
            aria-label={t('calendar.addOn', { date: todayIso })}
            onClick={() => { openAdd(todayIso) }}
          >+</button>
        </div>
        {dayItems.length === 0
          ? <div className={css.asideEmpty}>
            <span aria-hidden>◦ ◦ ◦</span>
            <p>{t('calendar.planEmpty')}</p>
          </div>
          : <ul className={css.planList}>
            {dayItems.map(item => (
              <li key={item.id}>
                <button
                  type="button"
                  title={calendarItemSummary(item)}
                  className={`${css.planRow} ${item.status === 'completed' ? css.planDone : ''} ${item.readonly ? css.planReadonly : ''}`}
                  onClick={() => { openEdit(item) }}
                >
                  <span className={`${css.planDot} ${css[dotClass(item.status)] ?? ''}`} aria-hidden />
                  <small>{item.event.allDay ? '全天' : item.time}</small>
                  <span className={css.planTitleText}>{item.title}</span>
                </button>
              </li>
            ))}
          </ul>}
      </section>
    </div>
    <CalendarItemForm
      t={t}
      form={form}
      draft={draft}
      setDraft={setDraft}
      calendars={calendars}
      busy={busy}
      uncertain={uncertain}
      error={error}
      onSave={saveItem}
      onRemove={removeItem}
      onClose={closeForm}
    />
  </>
}
