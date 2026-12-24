/** 人力单据关联字段输入：支持关键字远程检索、上级字段约束、已选回显与 facts 回填。 */
import { useEffect, useState } from 'react'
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
 * 渲染单个关联字段的检索框与下拉选择。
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
  const [keyword, setKeyword] = useState('')
  const [state, setState] = useState<ReferenceState>({ status: 'loading', options: [] })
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
        ...(value === '' ? {} : { selected: value }),
      }).then((options) => {
        if (!controller.signal.aborted) setState({ status: 'ready', options })
      }).catch(() => {
        if (!controller.signal.aborted) setState(previous => ({ status: 'error', options: previous.options }))
      })
    }, keyword.trim() === '' ? 0 : SEARCH_DEBOUNCE_MS)
    return () => { clearTimeout(timer); controller.abort() }
  }, [resource, field.name, keyword, parentValue, parentMissing, value])

  if (parentMissing) {
    return <div className={css.referenceField}>
      <select aria-label={field.title} value="" disabled>
        <option value="">请先填写{parentTitle ?? field.referenceParent}</option>
      </select>
    </div>
  }
  if (state.options.length === 0 && state.status === 'loading') {
    return <div className={css.referenceField}>
      <select aria-label={field.title} value={value} disabled>
        <option value="">正在加载关联选项…</option>
      </select>
    </div>
  }
  if (state.options.length === 0 && (state.status === 'error' || keyword.trim() === '')) {
    return <div className={css.referenceField}>
      <input aria-label={field.title} value={value} disabled={disabled}
        inputMode={field.type === 'integer' ? 'numeric' : undefined}
        placeholder={`输入${field.title}关联编号`}
        onChange={(event) => { onChange(field.name, event.target.value) }} />
    </div>
  }
  const options = state.options
  const missing = value !== '' && !options.some(option => option.value === value)
  return <div className={css.referenceField}>
    <input type="search" aria-label={`搜索${field.title}`} value={keyword} disabled={disabled}
      placeholder="输入关键字搜索" onChange={(event) => { setKeyword(event.target.value) }} />
    <select aria-label={field.title} value={value} disabled={disabled} onChange={(event) => {
      const next = event.target.value
      const option = options.find(item => item.value === next)
      onChange(field.name, next, option?.facts)
    }}>
      <option value="">请选择{field.title}</option>
      {missing && <option value={value}>{recordLabel !== undefined && recordLabel !== ''
        ? recordLabel : `${field.title} #${value}`}</option>}
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </div>
}
