/** 工作日历年月选择弹窗：点击年份或月份后以滚轮方式选择目标年月。 */
import { useEffect, useRef, useState } from 'react'
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from '../public-center.module.css'

/** 工作日历年月选择类型。 */
export type CalendarPeriodPickerKind = 'year' | 'month'

interface PeriodOption {
  readonly value: number
  readonly label: string
}

const YEAR_MIN = 1900
const YEAR_MAX = 2100
const WHEEL_ITEM_HEIGHT = 36
const YEAR_OPTIONS: readonly PeriodOption[] = Array.from(
  { length: YEAR_MAX - YEAR_MIN + 1 },
  (_, index) => {
    const year = YEAR_MIN + index
    return { value: year, label: `${year} 年` }
  },
)
const MONTH_OPTIONS: readonly PeriodOption[] = Array.from({ length: 12 }, (_, index) => ({
  value: index + 1,
  label: `${index + 1} 月`,
}))

/** 工作日历年月选择弹窗属性。 */
export interface CalendarPeriodPickerProps {
  readonly kind: CalendarPeriodPickerKind | undefined
  readonly year: number
  readonly month: number
  readonly onSelectYear: (year: number) => void
  readonly onSelectMonth: (month: number) => void
  readonly onClose: () => void
}

/**
 * 渲染工作日历年月选择弹窗。
 * @param props - 选择类型、当前年月与选择、关闭回调。
 * @returns 弹窗元素；未打开时返回 null。
 */
export function CalendarPeriodPicker(props: CalendarPeriodPickerProps) {
  if (props.kind === undefined) return null
  return <PeriodPickerModal key={props.kind} {...props} kind={props.kind} />
}

function PeriodPickerModal({
  kind,
  year,
  month,
  onSelectYear,
  onSelectMonth,
  onClose,
}: CalendarPeriodPickerProps & { readonly kind: CalendarPeriodPickerKind }) {
  const options = kind === 'year' ? YEAR_OPTIONS : MONTH_OPTIONS
  const initialValue = kind === 'year' ? year : month
  const initialIndex = Math.max(0, options.findIndex(option => option.value === initialValue))
  const [selected, setSelected] = useState(initialValue)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = listRef.current
    if (node !== null) node.scrollTop = initialIndex * WHEEL_ITEM_HEIGHT
  }, [initialIndex])

  const showIndex = (index: number): void => {
    const option = options[index]
    if (option === undefined) return
    setSelected(option.value)
    const node = listRef.current
    if (node !== null) node.scrollTop = index * WHEEL_ITEM_HEIGHT
  }

  const onScroll = (): void => {
    const node = listRef.current
    if (node === null) return
    const index = Math.min(options.length - 1, Math.max(0, Math.round(node.scrollTop / WHEEL_ITEM_HEIGHT)))
    const option = options[index]
    if (option !== undefined && option.value !== selected) setSelected(option.value)
  }

  const stepSelection = (delta: number): void => {
    const currentIndex = options.findIndex(option => option.value === selected)
    const nextIndex = Math.min(options.length - 1, Math.max(0, currentIndex + delta))
    showIndex(nextIndex)
  }

  const confirm = (): void => {
    if (kind === 'year') onSelectYear(selected)
    else onSelectMonth(selected)
  }

  return (
    <WorkbenchModal open title={kind === 'year' ? '选择年份' : '选择月份'} closeLabel="关闭"
      onClose={onClose} maxWidth={360}>
      <div className={css.stackTight}>
        <div className={css.periodWheelFrame}>
          <div ref={listRef} className={css.periodWheel} role="listbox" tabIndex={0}
            aria-label={kind === 'year' ? '年份选择滚轮' : '月份选择滚轮'}
            onScroll={onScroll}
            onKeyDown={(event) => {
              if (event.key === 'ArrowUp') { event.preventDefault(); stepSelection(-1) }
              else if (event.key === 'ArrowDown') { event.preventDefault(); stepSelection(1) }
              else if (event.key === 'Enter') { event.preventDefault(); confirm() }
            }}>
            {options.map((item, index) => (
              <button key={item.value} type="button" role="option" className={css.periodWheelOption}
                aria-selected={item.value === selected} onClick={() => { showIndex(index) }}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className={css.reportActions}>
          <button type="button" onClick={onClose}>取消</button>
          <button type="button" data-primary="true" onClick={confirm}>确定</button>
        </div>
      </div>
    </WorkbenchModal>
  )
}
