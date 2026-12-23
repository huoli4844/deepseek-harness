/** 插件登记、编辑、租户配置与版本发布表单的无状态展示。 */
import type { ChangeEvent } from 'react'
import type { PluginDraft, PluginEditor } from './plugin-model.ts'
import css from './plugins.module.css'

type PluginFieldChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void

interface FormProps {
  readonly editor: PluginEditor
  readonly draft: PluginDraft
  readonly busy: boolean
  readonly onChange: PluginFieldChange
}

function TextField({ label, name, value, disabled, onChange }: {
  readonly label: string
  readonly name: string
  readonly value: string
  readonly disabled: boolean
  readonly onChange: PluginFieldChange
}) {
  return <label className={css.field}><span>{label}</span>
    <input name={name} value={value} disabled={disabled} onChange={onChange} /></label>
}

/**
 * 展示后台插件配置字段，事件交由容器处理。
 * @param props - 受控草稿与操作类型。
 * @returns 配置表单。
 */
export function PluginForm({ editor, draft, busy, onChange }: FormProps) {
  const creating = editor.kind === 'create'
  const basic = creating || editor.kind === 'edit'
  const upload = creating || editor.kind === 'upload'
  const version = editor.kind === 'version'
  const identityLocked = creating && editor.createdId !== undefined
  return <div className={css.form}>
    {creating && <>
      {identityLocked && <p role="status">插件已登记，继续上传到记录 {editor.createdId}</p>}
      <TextField label="插件标识" name="pluginKey" value={draft.pluginKey} disabled={busy || identityLocked} onChange={onChange} />
      <label className={css.field}><span>发布范围</span>
        <select name="scope" value={draft.scope} disabled={busy || identityLocked} onChange={onChange}>
          <option value="global">平台全局</option><option value="tenant">指定租户</option>
        </select></label>
      {draft.scope === 'tenant' && <TextField label="所属租户 ID" name="ownerTenantId" value={draft.ownerTenantId}
        disabled={busy || identityLocked} onChange={onChange} />}
    </>}
    {basic && <fieldset className={css.group} disabled={busy}>
      <TextField label="插件名称" name="name" value={draft.name} disabled={busy} onChange={onChange} />
      <TextField label="分类" name="category" value={draft.category} disabled={busy} onChange={onChange} />
      <TextField label="图标标识或地址" name="icon" value={draft.icon} disabled={busy} onChange={onChange} />
      <label className={css.field}><span>插件说明</span><textarea name="description" value={draft.description} disabled={busy} onChange={onChange} /></label>
      <label className={css.check}><input name="mandatory" type="checkbox" checked={draft.mandatory} disabled={busy} onChange={onChange} />必须启用</label>
      {!creating && <label className={css.check}>
        <input name="published" type="checkbox" checked={draft.published} onChange={onChange} />发布插件</label>}
    </fieldset>}
    {upload && <>
      <TextField label="插件版本（例如 1.2.0）" name="version" value={draft.version} disabled={busy} onChange={onChange} />
      <label className={css.field}><span>插件 ZIP 包（服务端限制 50 MiB，上传请求限制 51 MiB）</span>
        <input name="file" type="file" accept=".zip,application/zip" disabled={busy}
          onChange={onChange} /></label>
      <p className={css.hint}>服务端会校验 ZIP 文件和内容。上传后版本保持未上架，可在版本管理中发布和设置推荐</p>
    </>}
    {(upload || version) && <>
      <TextField label="工作台兼容版本范围（留空表示不限）" name="workbenchVersionRange"
        value={draft.workbenchVersionRange} disabled={busy} onChange={onChange} />
      <label className={css.field}><span>版本说明</span><textarea name="releaseNotes" value={draft.releaseNotes}
        disabled={busy} onChange={onChange} /></label>
    </>}
    {version && <>
      <label className={css.check}><input name="versionPublished" type="checkbox" checked={draft.versionPublished}
        disabled={busy} onChange={onChange} />上架版本</label>
      <label className={css.check}><input name="recommended" type="checkbox" checked={draft.recommended}
        disabled={busy} onChange={onChange} />设为推荐版本</label>
    </>}
    {editor.kind === 'tenant' && <>
      <label className={css.check}><input name="tenantEnabled" type="checkbox" checked={draft.tenantEnabled}
        disabled={busy} onChange={onChange} />为当前所属租户启用</label>
      <TextField label="允许的插件版本范围（留空表示不限）" name="allowedVersionRange"
        value={draft.allowedVersionRange} disabled={busy} onChange={onChange} />
    </>}
  </div>
}
