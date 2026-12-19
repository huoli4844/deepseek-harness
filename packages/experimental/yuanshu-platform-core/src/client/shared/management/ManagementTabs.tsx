/** 管理内容页标签导航；仅组织页内信息，不引入侧栏或数据访问。 */
import { useId } from 'react'
import type { KeyboardEvent } from 'react'
import css from './management.module.css'

/** 标签项以受控值切换，支持左右方向键与首尾键；segmented 用于中心级分段导航。 */
export function ManagementTabs({ label, items, value, onChange, variant = 'underline' }: {
  readonly label: string
  readonly items: readonly { readonly id: string; readonly label: string }[]
  readonly value: string
  readonly onChange: (value: string) => void
  readonly variant?: 'underline' | 'segmented'
}) {
  const prefix = useId()
  const keyboard = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = event.key === 'ArrowRight' ? (index + 1) % items.length
      : event.key === 'ArrowLeft' ? (index + items.length - 1) % items.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : undefined
    if (next === undefined) return
    const item = items[next]
    if (!item) return
    event.preventDefault(); onChange(item.id)
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }
  return <div className={variant === 'segmented' ? css.tabsSegmented : css.tabs} role="tablist" aria-label={label}>{items.map((item, index) =>
    <button type="button" role="tab" key={item.id} id={`${prefix}-${item.id}`} aria-selected={value === item.id}
      tabIndex={value === item.id ? 0 : -1} onClick={() => { onChange(item.id) }}
      onKeyDown={(event) => { keyboard(event, index) }}>{item.label}</button>)}</div>
}
