/** 元枢市场后台条目管理弹窗的展示层：只渲染编辑表单或删除确认，不直接请求网络。 */
import type { ChangeEvent } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AgentEditDraft, CatalogAdminTarget, DictOption, SkillEditDraft } from './catalog-admin-model.ts'
import { categoryOptionsWithCurrent } from './catalog-admin-viewmodel.ts'
import css from './plugins.module.css'

/** 后台技能与智能体编辑删除弹窗的展示属性。 */
export interface CatalogAdminDialogViewProps {
  readonly target: CatalogAdminTarget
  readonly loading: boolean
  readonly busy: boolean
  readonly error: string | undefined
  readonly skillDraft: SkillEditDraft | undefined
  readonly agentDraft: AgentEditDraft | undefined
  readonly categoryOptions: readonly DictOption[]
  readonly onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void
  readonly onClose: () => void
  readonly onSubmit: () => void
}

function dialogTitle(target: CatalogAdminTarget): string {
  if (target.mode === 'delete') return target.kind === 'skill' ? '删除技能' : '删除智能体'
  return target.kind === 'skill' ? '编辑技能' : '编辑智能体'
}

function targetLabel(target: CatalogAdminTarget): string {
  return target.kind === 'skill' ? '技能' : '智能体'
}

function deleteMessage(target: CatalogAdminTarget): string {
  const name = target.name === '' ? target.id : target.name
  if (target.kind === 'skill') return `确认删除技能“${name}”？删除后将停止分发。`
  return `确认删除智能体“${name}”（${target.id}）？删除后将无法从元枢市场下载。`
}

function SkillFields({ draft, options, busy, onChange }: {
  readonly draft: SkillEditDraft
  readonly options: readonly DictOption[]
  readonly busy: boolean
  readonly onChange: CatalogAdminDialogViewProps['onChange']
}) {
  const categories = categoryOptionsWithCurrent(options, draft.category)
  return <div className={css.form}>
    <label className={css.field}><span>显示名称</span>
      <input name="displayName" value={draft.displayName} disabled={busy} onChange={onChange} /></label>
    <label className={css.field}><span>说明</span>
      <textarea name="description" value={draft.description} disabled={busy} onChange={onChange} /></label>
    <div className={css.grid2}>
      <label className={css.field}><span>分类</span>
        {categories.length > 0
          ? <select name="category" value={draft.category} disabled={busy} onChange={onChange}>
            <option value="">未分类</option>
            {categories.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          : <input name="category" value={draft.category} disabled={busy} onChange={onChange} />}</label>
      <label className={css.field}><span>版本</span>
        <input name="version" value={draft.version} disabled={busy} onChange={onChange} /></label>
      <label className={css.field}><span>作者</span>
        <input name="author" value={draft.author} disabled={busy} onChange={onChange} /></label>
      <label className={css.field}><span>标签（逗号分隔）</span>
        <input name="tags" value={draft.tags} disabled={busy} onChange={onChange} /></label>
    </div>
    <label className={css.field}><span>内容</span>
      <textarea name="content" value={draft.content} disabled={busy} onChange={onChange} /></label>
  </div>
}

function AgentFields({ target, draft, busy, onChange }: {
  readonly target: CatalogAdminTarget
  readonly draft: AgentEditDraft
  readonly busy: boolean
  readonly onChange: CatalogAdminDialogViewProps['onChange']
}) {
  return <div className={css.form}>
    <p className={css.hint}>智能体编码：{target.id}（不可修改）</p>
    <label className={css.field}><span>名称</span>
      <input name="name" value={draft.name} disabled={busy} onChange={onChange} /></label>
    <label className={css.field}><span>说明</span>
      <textarea name="description" value={draft.description} disabled={busy} onChange={onChange} /></label>
    <label className={css.field}><span>标签（逗号分隔）</span>
      <input name="tags" value={draft.tags} disabled={busy} onChange={onChange} /></label>
  </div>
}

/**
 * 渲染技能或智能体的编辑表单与删除确认弹窗。
 * @param props - 弹窗状态与统一事件处理器。
 * @returns 管理弹窗视图。
 */
export function CatalogAdminDialogView({ target, loading, busy, error, skillDraft, agentDraft,
  categoryOptions, onChange, onClose, onSubmit }: CatalogAdminDialogViewProps) {
  const deleting = target.mode === 'delete'
  const editing = target.mode === 'edit'
  const formReady = editing && !loading && (target.kind === 'skill' ? skillDraft !== undefined : agentDraft !== undefined)
  const label = targetLabel(target)
  return <Modal open closeLabel="关闭" title={dialogTitle(target)} onClose={onClose} maxWidth={640}
    footer={<>
      <Button onClick={onClose} disabled={busy}>取消</Button>
      <Button onClick={onSubmit} disabled={busy || loading || (editing && !formReady)}>
        {busy ? '正在提交…' : deleting ? '确认删除' : `保存${label}`}
      </Button>
    </>}>
    {error !== undefined && <p role="alert" className={css.error}>{error}</p>}
    {deleting && <p>{deleteMessage(target)}</p>}
    {editing && loading && <p className={css.hint}>正在读取{label}详情…</p>}
    {editing && target.kind === 'skill' && !loading && skillDraft !== undefined &&
      <SkillFields draft={skillDraft} options={categoryOptions} busy={busy} onChange={onChange} />}
    {editing && target.kind === 'agent' && agentDraft !== undefined &&
      <AgentFields target={target} draft={agentDraft} busy={busy} onChange={onChange} />}
  </Modal>
}
