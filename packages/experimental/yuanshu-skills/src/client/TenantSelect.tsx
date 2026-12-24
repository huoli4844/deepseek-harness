/** 插件所属租户下拉选择与失败重试。 */
import type { ChangeEvent } from 'react'
import type { TenantOption } from './plugin-model.ts'
import css from './plugins.module.css'

/** 所属租户选择组件属性。 */
export interface TenantSelectProps {
  readonly label: string
  readonly name: string
  readonly value: string
  readonly options: readonly TenantOption[]
  readonly loading: boolean
  readonly failed: boolean
  readonly disabled: boolean
  readonly placeholder: string
  readonly loadingText: string
  readonly errorText: string
  readonly retryText: string
  readonly onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void
  readonly onRetry: () => void
}

function optionText(option: TenantOption): string {
  return option.code === '' ? option.name : `${option.name}（${option.code}）`
}

/**
 * 渲染带必填标记的租户列表选择框，加载失败时显示提示与重试按钮。
 * @param props - 选项、加载状态与变更回调。
 * @returns 租户选择字段。
 */
export function TenantSelect(props: TenantSelectProps) {
  const { label, name, value, options, loading, failed, disabled, placeholder, loadingText, errorText, retryText,
    onChange, onRetry } = props
  return <div className={css.field}>
    <span>{label}<span className={css.required} aria-hidden="true">*</span></span>
    <select name={name} aria-label={label} value={value} disabled={disabled || loading || failed} onChange={onChange}>
      <option value="" disabled>{loading ? loadingText : placeholder}</option>
      {options.map(option => <option key={option.id} value={option.id}>{optionText(option)}</option>)}
    </select>
    {failed && <span className={css.fieldError} role="alert">{errorText}
      <button type="button" className={css.retryButton} disabled={disabled} onClick={onRetry}>{retryText}</button></span>}
  </div>
}
