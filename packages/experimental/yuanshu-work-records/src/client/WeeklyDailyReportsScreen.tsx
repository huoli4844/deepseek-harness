/** 编排日报、周报和工时三种显示模式；共用月份与所选日期，工时视图支持个人记录增删改查。 */
import { type WorkbenchT, beijingDate } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { WeeklyReportCalendar } from './WeeklyReportCalendar.tsx'
import { DailyReportCalendar } from './DailyReportCalendar.tsx'
import { LaborReportCalendar } from './LaborReportCalendar.tsx'
import { reportCalendarStyles as css } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

type ReportMode = 'daily' | 'weekly' | 'labor'

const MODE_LABELS = {
  daily: 'reportCalendar.daily', weekly: 'reportCalendar.weekly', labor: 'reportCalendar.labor',
} as const

/** 日报/周报/工时模式胶囊：样式与日程日历页的视角切换按钮一致。 */
function modeSwitcher(mode: ReportMode, setMode: (mode: ReportMode) => void, t: WorkbenchT): ReactNode {
  return <div className={css.modeGroup} role="group" aria-label={t('reportCalendar.mode')}>
    {(['daily', 'weekly', 'labor'] as const).map(name => (
      <button key={name} type="button" className={mode === name ? css.modeButtonActive : css.modeButton}
        aria-pressed={mode === name} onClick={() => { setMode(name) }}>
        {t(MODE_LABELS[name])}
      </button>
    ))}
  </div>
}

/** 切换报告模式时保留月份和日期，仅改变当前视图的查询与选中粒度。 */
export function WeeklyDailyReportsScreen({ t }: { readonly t: WorkbenchT; readonly role?: string | undefined }) {
  const today = beijingDate()
  const [mode, setMode] = useState<ReportMode>('weekly')
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const [date, setDate] = useState(() => today)
  const goMonth = (next: string) => {
    setMonth(next)
    setDate(next === today.slice(0, 7) ? today : `${next}-01`)
  }
  const props = { t, month, date, onMonth: goMonth, onDate: setDate }
  const switcher = modeSwitcher(mode, setMode, t)
  // 切换按钮渲染在页面头部右上角，不单独占用一行。
  return mode === 'weekly'
    ? <WeeklyReportCalendar {...props} modeSwitcher={switcher} />
    : mode === 'daily'
      ? <DailyReportCalendar {...props} modeSwitcher={switcher} />
      : <LaborReportCalendar {...props} modeSwitcher={switcher} />
}
