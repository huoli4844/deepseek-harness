/** 日程日历固定页面：月/年网格展示真实个人日程，编辑与删除等待后台回执，不混入演示任务。 */
import {
  calendarToday,
  isoOf,
  useCalendarItems,
  type CalendarItem,
  lunarLabel,
  calendarItemSummary,
  CalendarItemForm,
  type WorkbenchT,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { useCallback, useMemo, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { engineeringCalendarStyles as css } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import layoutCss from './panel.module.css'


/** 星期文案 key（周一开头，与 `week.*` 文案对应）。 */
const WEEKDAYS: readonly ('week.0' | 'week.1' | 'week.2' | 'week.3' | 'week.4' | 'week.5' | 'week.6')[] = ['week.0', 'week.1', 'week.2', 'week.3', 'week.4', 'week.5', 'week.6']

type ViewMode = 'month' | 'year'

/**
 * 渲染工程日历页。
 * @param props.t - 命名空间翻译函数。
 */
export function ProjectCalendar({ t }: { readonly t: WorkbenchT }) {
  const [view, setView] = useState<ViewMode>('month')
  const today = useMemo(() => calendarToday(), [])
  // 锚点日期：月视图围绕它渲染；年视图用它取年份。
  const [anchor, setAnchor] = useState(today)
  const { allItems, legacyPresent, calendars, loading, busy, uncertain, error, notice, form, draft, setDraft,
    openAdd, openEdit, closeForm, saveItem, removeItem } = useCalendarItems()

  /** 按日历视图平移锚点（月 / 年）。 */
  const shift = (direction: 1 | -1) => {
    const next = new Date(anchor)
    if (view === 'month') next.setMonth(next.getMonth() + direction)
    else next.setFullYear(next.getFullYear() + direction)
    setAnchor(next)
  }

  /** 月视图的 42 个格子（周一开头）。 */
  const monthCells = useMemo(() => {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    const offset = (first.getDay() + 6) % 7
    const start = new Date(first)
    start.setDate(start.getDate() - offset)
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start)
      date.setDate(start.getDate() + index)
      return { iso: isoOf(date), date, inMonth: date.getMonth() === anchor.getMonth() }
    })
  }, [anchor])

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarItem[]>()
    for (const item of allItems) {
      const list = map.get(item.date) ?? []
      map.set(item.date, [...list, item])
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'))
    }
    return map
  }, [allItems])

  const todayIso = isoOf(today)
  const goToday = useCallback(() => { setAnchor(calendarToday()); setSelectedIso(todayIso) }, [todayIso])
  // 「当天事项」聚焦的日期（默认今天；点击日历格切换）。
  const [selectedIso, setSelectedIso] = useState(todayIso)

  /** 日历头部标题文案。 */
  const periodTitle = view === 'month'
    ? t('calendar.periodTitle', { year: String(anchor.getFullYear()), month: String(anchor.getMonth() + 1) })
    : t('calendar.yearTitle', { year: String(anchor.getFullYear()) })

  /** 渲染单日的事项 chips。 */
  const renderChips = (iso: string, compact: boolean) => {
    const dayItems = itemsByDate.get(iso) ?? []
    const visible = compact ? dayItems.slice(0, 2) : dayItems.slice(0, 4)
    return <>
      {visible.map(item => (
        <button
          key={item.id}
          type="button"
          className={`${css.chip} ${css[`status${item.status.charAt(0).toUpperCase()}${item.status.slice(1)}`] ?? ''} ${item.readonly ? css.chipReal : ''}`}
          onClick={(event) => {
            event.stopPropagation()
            openEdit(item)
          }}
          title={calendarItemSummary(item)}
        >
          <small>{item.event.allDay ? '全天' : item.time}</small>
          <span>{item.title}</span>
        </button>
      ))}
      {dayItems.length > visible.length && <span className={css.more}>{t('calendar.more', { count: String(dayItems.length - visible.length) })}</span>}
    </>
  }

  const monthPrefix = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}`
  const monthItems = allItems.filter(item => item.date.startsWith(monthPrefix)).length
  const todayItems = allItems.filter(item => item.date === todayIso).length
  const statValue = (value: number) => loading ? '— — —' : String(value)
  return <div className={css.screen}>
    <section className={layoutCss.calendarHero} aria-label="日程概览">
      <div className={layoutCss.calendarHeroText}>
        <span className={layoutCss.calendarHeroEyebrow}>日历 · 个人日程</span>
        <h1 className={layoutCss.calendarHeroTitle}>个人日程概览</h1>
      </div>
      <div className={layoutCss.calendarStats}>
        <article className={layoutCss.calendarStat}>
          <span>本月日程</span>
          <strong>{statValue(monthItems)}</strong>
          <small>{periodTitle}</small>
        </article>
        <article className={layoutCss.calendarStat}>
          <span>今日安排</span>
          <strong>{statValue(todayItems)}</strong>
          <small>{todayIso}</small>
        </article>
        <article className={layoutCss.calendarStat}>
          <span>我的日历</span>
          <strong>{statValue(calendars.length)}</strong>
          <small>可编辑与只读日历</small>
        </article>
      </div>
    </section>
    {loading && <p role="status">正在加载日程…</p>}
    {error && !form && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {legacyPresent && <p role="status">检测到旧版本地事项，原缓存已保留，未自动上传或合并到当前账号。</p>}
    <div className={css.layout}>
      <div className={css.main}>
        {/* 周期导航：‹ 标题 › + 视角切换（月 / 年）+ 今天。 */}
        <div className={css.toolbar}>
          <div className={css.navGroup}>
            <button type="button" className={css.navArrow} aria-label={t('calendar.prev')} onClick={() => { shift(-1) }}>‹</button>
            <h2 className={css.periodTitle}>{periodTitle}</h2>
            <button type="button" className={css.navArrow} aria-label={t('calendar.next')} onClick={() => { shift(1) }}>›</button>
          </div>
          <div className={css.headerActions}>
            {(['month', 'year'] as const).map(mode => (
              <button
                key={mode}
                type="button"
                className={view === mode ? css.viewButtonActive : css.viewButton}
                onClick={() => { setView(mode) }}
                aria-pressed={view === mode}
              >
                {t(`calendar.view.${mode}`)}
              </button>
            ))}
            <Button variant="outline" onClick={goToday}>{t('calendar.today')}</Button>
          </div>
        </div>

        {/* 月视图：大日历网格。 */}
        {view === 'month' && <div className={css.monthGrid} role="grid" aria-label={periodTitle}>
          {Array.from({ length: 7 }, (_, index) => (
            <div key={`wd-${index}`} className={css.weekday}>{t(WEEKDAYS[index] ?? 'week.0')}</div>
          ))}
          {monthCells.map((cell) => {
            const dayItems = itemsByDate.get(cell.iso) ?? []
            return <div
              key={cell.iso}
              className={[
                css.dayCell,
                cell.inMonth ? '' : css.dayOutside,
                cell.iso === selectedIso ? css.daySelected : '',
                cell.iso === todayIso ? css.dayToday : '',
              ].filter(Boolean).join(' ')}
              onClick={() => { setSelectedIso(cell.iso) }}
            >
              <div className={css.dayHead}>
                <span className={css.dayHeadDate}>
                  <span className={css.dayNumber}>{cell.date.getDate()}</span>
                  {/* 农历日名紧随公历日号；初一显示农历月名（如「正月」）。 */}
                  <span className={css.dayLunar}>{lunarLabel(cell.date)}</span>
                </span>
                <button
                  type="button"
                  className={css.dayAdd}
                  aria-label={t('calendar.addOn', { date: cell.iso })}
                  onClick={(event) => {
                    event.stopPropagation()
                    setSelectedIso(cell.iso)
                    openAdd(cell.iso)
                  }}
                >+</button>
              </div>
              <div className={css.chipList}>{renderChips(cell.iso, false)}</div>
              {/* 悬停 tooltip：鼠标移入日期格时展示当天事项完整列表，移走即消失（pointer-events 穿透不挡点击）。 */}
              {dayItems.length > 0 && <div className={css.dayTooltip} aria-hidden>
                <div className={css.dayTooltipHead}>{cell.iso}</div>
                <ul className={css.dayTooltipList}>
                  {dayItems.map(item => <li key={item.id}>
                    <span className={`${css.planDot} ${css[`dot${item.status.charAt(0).toUpperCase()}${item.status.slice(1)}`] ?? ''}`} aria-hidden />
                    <small>{item.event.allDay ? '全天' : item.time}</small>
                    <span>{item.title}</span>
                  </li>)}
                </ul>
              </div>}
            </div>
          })}
        </div>}

        {/* 年视图：12 个迷你月历。 */}
        {view === 'year' && <div className={css.yearGrid} aria-label={periodTitle}>
          {Array.from({ length: 12 }, (_, monthIndex) => {
            const first = new Date(anchor.getFullYear(), monthIndex, 1)
            const offset = (first.getDay() + 6) % 7
            const dayCount = new Date(anchor.getFullYear(), monthIndex + 1, 0).getDate()
            return <button
              key={monthIndex}
              type="button"
              className={css.miniMonth}
              aria-label={t('calendar.miniTitle', { month: String(monthIndex + 1) })}
              onClick={() => {
                setAnchor(new Date(anchor.getFullYear(), monthIndex, 1))
                setView('month')
              }}
            >
              <span className={css.miniTitle}>{t('calendar.miniTitle', { month: String(monthIndex + 1) })}</span>
              <span className={css.miniGrid}>
                {Array.from({ length: offset }, (_, padIndex) => <span key={`pad-${padIndex}`} />)}
                {Array.from({ length: dayCount }, (_, dayIndex) => {
                  const iso = isoOf(new Date(anchor.getFullYear(), monthIndex, dayIndex + 1))
                  const count = itemsByDate.get(iso)?.length ?? 0
                  return <span
                    key={iso}
                    className={`${css.miniDay} ${count > 0 ? css.miniDayBusy : ''} ${iso === todayIso ? css.miniDayToday : ''}`}
                  >
                    {dayIndex + 1}
                  </span>
                })}
              </span>
            </button>
          })}
        </div>}
      </div>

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
  </div>
}
