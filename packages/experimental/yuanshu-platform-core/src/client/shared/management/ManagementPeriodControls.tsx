/** 紧凑期间选择器；受控展示，不读取数据或保存状态。 */
import type { ManagementPeriod } from './period-model.ts'
import css from './management.module.css'

/** 页面右侧统一显示期间与北京时间更新时间。 */
export function ManagementPeriodControls({ month, mode, onMonth, onMode, updated }: {
  readonly month: string
  readonly mode: ManagementPeriod
  readonly onMonth: (value: string) => void
  readonly onMode: (value: ManagementPeriod) => void
  readonly updated?: string | undefined
}) {
  return <div className={css.periodControls}>
    <label>分析期间<select aria-label="分析期间" value={mode} onChange={(event) => {
      const value = event.target.value
      if (value === 'month' || value === 'half-year' || value === 'year') onMode(value)
    }}><option value="month">月度</option><option value="half-year">半年度</option><option value="year">全年</option></select></label>
    {mode === 'month' ? <input aria-label="分析月份" type="month" value={month}
      onChange={(event) => { if (event.target.value) onMonth(event.target.value) }} />
      : <><input aria-label="分析年份" type="number" min="1" max="9999" value={Number(month.slice(0, 4))}
        onChange={(event) => { const year = Number(event.target.value)
          if (Number.isInteger(year) && year > 0 && year <= 9999) onMonth(`${String(year).padStart(4, '0')}${month.slice(4)}`)
        }} />{mode === 'half-year' && <select aria-label="分析半年" value={Number(month.slice(5)) <= 6 ? '01' : '07'}
        onChange={(event) => { onMonth(`${month.slice(0, 4)}-${event.target.value}`) }}>
        <option value="01">上半年</option><option value="07">下半年</option></select>}</>}
    {updated && <span>更新于 {updated}</span>}
  </div>
}
