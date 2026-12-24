/** 插件提交表单的角色授权字段：访问模式与可访问角色多选。 */
import type { ChangeEvent } from 'react'
import type { PluginAccessMode, RoleOption } from './plugin-model.ts'
import css from './plugins.module.css'

/** 角色授权字段文案。 */
export interface RoleAccessCopy {
  readonly modeLabel: string
  readonly modeAll: string
  readonly modeRoles: string
  readonly modeNone: string
  readonly rolesLabel: string
  readonly loadingText: string
  readonly errorText: string
  readonly emptyText: string
  readonly retryText: string
}

/** 角色授权字段属性。 */
export interface RoleAccessFieldsProps {
  readonly mode: PluginAccessMode
  readonly selectedRoleIds: readonly string[]
  readonly options: readonly RoleOption[]
  readonly loading: boolean
  readonly failed: boolean
  readonly disabled: boolean
  readonly copy: RoleAccessCopy
  readonly onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void
  readonly onRetry: () => void
}

function roleText(option: RoleOption): string {
  return option.code === '' ? option.name : `${option.name}（${option.code}）`
}

/**
 * 渲染插件访问模式与角色多选列表，角色列表加载失败时提供重试。
 * @param props - 当前选择、角色选项、加载状态与变更回调。
 * @returns 角色授权字段。
 */
export function RoleAccessFields(props: RoleAccessFieldsProps) {
  const { mode, selectedRoleIds, options, loading, failed, disabled, copy, onChange, onRetry } = props
  const selectable = options.filter(option => option.active)
  return <div className={css.group}>
    <label className={css.field}><span>{copy.modeLabel}</span>
      <select name="accessMode" aria-label={copy.modeLabel} value={mode} disabled={disabled} onChange={onChange}>
        <option value="all">{copy.modeAll}</option>
        <option value="roles">{copy.modeRoles}</option>
        <option value="none">{copy.modeNone}</option>
      </select></label>
    {mode === 'roles' && <div className={css.field} role="group" aria-label={copy.rolesLabel}>
      <span>{copy.rolesLabel}<span className={css.required} aria-hidden="true">*</span></span>
      {loading && <p className={css.hint}>{copy.loadingText}</p>}
      {failed && <span className={css.fieldError} role="alert">{copy.errorText}
        <button type="button" className={css.retryButton} disabled={disabled} onClick={onRetry}>{copy.retryText}</button></span>}
      {!loading && !failed && selectable.length === 0 && <p className={css.hint}>{copy.emptyText}</p>}
      {!loading && !failed && selectable.length > 0 && <div className={css.roleList}>
        {selectable.map(option => <label className={css.check} key={option.id}>
          <input type="checkbox" name="roleIds" value={option.id} checked={selectedRoleIds.includes(option.id)}
            disabled={disabled} onChange={onChange} />{roleText(option)}
        </label>)}
      </div>}
    </div>}
  </div>
}
