/** 人力单据关联字段输入：可搜索 combobox，支持关键字远程检索、上级字段约束、已选回显与 facts 回填。 */
import { useEffect, useId, useState } from 'react'
import { fetchHrFieldOptions } from './hr-resource-source.ts'
import type { HrFieldDef, HrFieldOption } from './hr-resource-model.ts'
import css from './hr-record-form.module.css'

/** 关键字输入后的检索延迟，避免逐字触发请求。 */
const SEARCH_DEBOUNCE_MS = 220

interface ReferenceState {
  readonly status: 'loading' | 'ready' | 'error'
  readonly options: readonly HrFieldOption[]
}

/**
 * 渲染单个关联字段的可搜索下拉输入，支持键盘选择、清除与已选值补查。
 * @param props - 资源标识、字段定义、当前值与上级字段值。
 * @returns 关联字段输入控件。
 */
export function HrReferenceField({ resource, field, value, parentValue, parentTitle, recordLabel, disabled, onChange }: {
  readonly resource: string
  readonly field: HrFieldDef
  readonly value: string
  readonly parentValue?: string | undefined
  readonly parentTitle?: string | undefined
  readonly recordLabel?: string | undefined
  readonly disabled: boolean
  readonly onChange: (fieldName: string, value: string, facts?: Readonly<Record<string, unknown>>) => void
}) {
  const listId = useId()
  const [keyword, setKeyword] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [state, setState] = useState<ReferenceState>({ status: 'loading', options: [] })
  const [selectedOption, setSelectedOption] = useState<HrFieldOption>()
  const parentMissing = field.referenceParent !== undefined && (parentValue ?? '') === ''
  useEffect(() => {
    if (parentMissing) {
      setState({ status: 'ready', options: [] })
      return
    }
    const controller = new AbortController()
    setState(previous => ({ status: 'loading', options: previous.options }))
    const timer = setTimeout(() => {
      void fetchHrFieldOptions(resource, field.name, controller.signal, {
        ...(keyword.trim() === '' ? {} : { keyword: keyword.trim() }),
        ...(parentValue !== undefined && parentValue !== '' ? { parent: parentValue } : {}),
      }).then((options) => {
        if (!controller.signal.aborted) setState({ status: 'ready', options })
      }).catch(() => {
        if (!controller.signal.aborted) setState(previous => ({ status: 'error', options: previous.options }))
      })
    }, keyword.trim() === '' ? 0 : SEARCH_DEBOUNCE_MS)
    return () => { clearTimeout(timer); controller.abort() }
  }, [resource, field.name, keyword, parentValue, parentMissing])
  useEffect(() => {
    if (value === '') {
      setSelectedOption(undefined)
      return
    }
    const matched = state.options.find(option => option.value === value)
    if (matched !== undefined) {
      setSelectedOption(matched)
      return
    }
    const controller = new AbortController()
    // selected 参数只返回该已选记录，不能与列表查询合并，仅在当前值不在候选中时补查标签。
    void fetchHrFieldOptions(resource, field.name, controller.signal, { selected: value }).then((options) => {
      if (!controller.signal.aborted) setSelectedOption(options.find(option => option.value === value))
    }).catch(() => {
      if (!controller.signal.aborted) setSelectedOption(undefined)
    })
    return () => { controller.abort() }
  }, [resource, field.name, state.options, value])

  if (parentMissing) {
    const parent = field.referenceParent ?? ''
    const hint = parentTitle ?? parent
    return <div className={css.referenceField}>
      <input type="text" role="combobox" aria-label={field.title} value="" disabled
        placeholder={`请先填写${hint}`} aria-expanded="false" />
      <span className={css.referenceHint}>请先填写{hint}</span>
    </div>
  }
  if (state.options.length === 0 && (state.status === 'error' || (state.status === 'ready' && keyword.trim() === ''))) {
    return <div className={css.referenceField}>
      <input aria-label={field.title} value={value} disabled={disabled}
        inputMode={field.type === 'integer' ? 'numeric' : undefined}
        placeholder={`输入${field.title}关联编号`}
        onChange={(event) => { onChange(field.name, event.target.value) }} />
    </div>
  }
  const options = state.options
  const missingLabel = selectedOption?.label
    ?? (recordLabel !== undefined && recordLabel !== '' ? recordLabel : `${field.title} #${value}`)
  const missing = keyword.trim() === '' && value !== '' && !options.some(option => option.value === value)
  const listOptions: readonly HrFieldOption[] = missing
    ? [{ value, label: missingLabel }, ...options] : options
  const displayLabel = value === '' ? '' : missingLabel
  const selectOption = (option: HrFieldOption): void => {
    onChange(field.name, option.value, option.facts)
    setSelectedOption(option)
    setOpen(false)
    setKeyword('')
    setActiveIndex(-1)
  }
  const openList = (): void => {
    if (disabled) return
    if (!open) { setOpen(true); setKeyword(''); setActiveIndex(-1) }
  }
  const closeList = (): void => { setOpen(false); setKeyword(''); setActiveIndex(-1) }
  return <div className={css.referenceField}>
    <div className={css.comboboxControl}>
      <input className={css.comboboxInput} type="text" role="combobox" aria-label={field.title}
        aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${String(activeIndex)}` : undefined}
        autoComplete="off" disabled={disabled} value={open ? keyword : displayLabel}
        placeholder={open ? `输入关键字搜索${field.title}` : `搜索或选择${field.title}`}
        onFocus={openList} onClick={openList} onBlur={closeList}
        onChange={(event) => { setOpen(true); setKeyword(event.target.value); setActiveIndex(-1) }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
            setActiveIndex(index => Math.min(index + 1, listOptions.length - 1))
          } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            setActiveIndex(index => Math.max(index - 1, 0))
          } else if (event.key === 'Enter' && open) {
            const picked = activeIndex >= 0 ? listOptions[activeIndex] : undefined
            if (picked !== undefined) { event.preventDefault(); selectOption(picked) }
          } else if (event.key === 'Escape') {
            closeList()
          }
        }} />
      {value !== '' && !disabled && <button type="button" className={css.comboboxClear}
        aria-label={`清除${field.title}`} onMouseDown={(event) => { event.preventDefault() }}
        onClick={() => {
          onChange(field.name, '')
          setSelectedOption(undefined)
          setOpen(false)
          setKeyword('')
        }}>清除</button>}
    </div>
    {open && <ul className={css.comboboxList} id={listId} role="listbox" aria-label={`${field.title}选项`}>
      {state.status === 'loading' && options.length === 0
        && <li className={css.comboboxMessage}>正在加载关联选项…</li>}
      {state.status === 'error' && options.length === 0
        && <li className={css.comboboxMessage}>关联选项读取失败，请稍后重试。</li>}
      {state.status === 'ready' && listOptions.length === 0
        && <li className={css.comboboxMessage}>没有匹配的选项。</li>}
      {listOptions.map((option, index) => <li key={option.value} id={`${listId}-${String(index)}`}
        role="option" aria-selected={option.value === value} className={css.comboboxOption}
        data-active={index === activeIndex ? 'true' : undefined}
        onMouseDown={(event) => { event.preventDefault() }}
        onClick={() => { selectOption(option) }}>{option.label}</li>)}
    </ul>}
  </div>
}
