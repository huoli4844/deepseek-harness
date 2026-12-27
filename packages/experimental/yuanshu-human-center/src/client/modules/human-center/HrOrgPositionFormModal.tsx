/** 标准岗位新建/编辑弹窗：校验必填项并提交给调用方，保存中禁止重复操作，失败保留输入。 */
import { useCallback, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrOrgPosition, HrOrgPositionDraft } from './hr-org-model.ts'
import css from './hr-position.module.css'

/**
 * 渲染标准岗位表单弹窗；编辑时编码只读，服务端保存成功后由调用方关闭弹窗。
 * @param props - 表单模式、编辑中的岗位、保存与关闭回调。
 * @returns 标准岗位新建/编辑弹窗。
 */
export function HrOrgPositionFormModal({ mode, position, onClose, onSubmit }: {
  readonly mode: 'create' | 'edit'
  readonly position?: HrOrgPosition | undefined
  readonly onClose: () => void
  readonly onSubmit: (draft: HrOrgPositionDraft) => Promise<void>
}) {
  const [values, setValues] = useState<HrOrgPositionDraft>(() => ({
    name: position?.name ?? '',
    code: position?.code ?? '',
    sequence: position?.sequence ?? '',
    description: position?.description ?? '',
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const close = useCallback(() => { if (!busy) onClose() }, [busy, onClose])
  const update = (key: keyof HrOrgPositionDraft, value: string): void => {
    setValues(previous => ({ ...previous, [key]: value }))
    setError('')
  }
  const submit = async (): Promise<void> => {
    if (busy) return
    const name = values.name.trim()
    const code = values.code.trim()
    if (name === '') { setError('请填写岗位名称。'); return }
    if (mode === 'create' && code === '') { setError('请填写岗位编码。'); return }
    setBusy(true)
    setError('')
    try {
      await onSubmit({
        name,
        code,
        sequence: values.sequence.trim(),
        description: values.description.trim(),
      })
      setBusy(false)
      onClose()
    } catch (failure) {
      setBusy(false)
      setError(failure instanceof Error && failure.message.trim() !== '' ? failure.message : '保存标准岗位失败，请稍后重试。')
    }
  }
  const title = mode === 'create'
    ? '新建标准岗位'
    : `编辑标准岗位${position !== undefined && position.name.trim() !== '' ? `：${position.name.trim()}` : ''}`
  return <WorkbenchModal open title={title} closeLabel="关闭" onClose={close} maxWidth={560}>
    <form className={css.form} onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <p className={css.lead}>{mode === 'create'
        ? '填写岗位名称、编码、序号与职责说明，保存后同步到标准岗位目录。'
        : '可修改岗位名称、序号与职责说明；岗位编码创建后不可修改。'}</p>
      <div className={css.fields}>
        <label className={css.field}>
          <span>岗位名称<em className={css.required} aria-hidden="true"> *</em></span>
          <input type="text" value={values.name} disabled={busy} autoFocus
            onChange={(event) => { update('name', event.target.value) }} />
        </label>
        <label className={css.field}>
          <span>岗位编码{mode === 'create' && <em className={css.required} aria-hidden="true"> *</em>}</span>
          <input type="text" value={values.code} disabled={busy || mode === 'edit'}
            onChange={(event) => { update('code', event.target.value) }} />
        </label>
        <label className={`${css.field} ${css.wide}`}>
          <span>序号</span>
          <input type="text" value={values.sequence} disabled={busy}
            onChange={(event) => { update('sequence', event.target.value) }} />
        </label>
        <label className={`${css.field} ${css.wide}`}>
          <span>职责说明</span>
          <textarea rows={4} value={values.description} disabled={busy}
            onChange={(event) => { update('description', event.target.value) }} />
        </label>
      </div>
      {mode === 'edit' && <p className={css.hint}>岗位编码创建后不可修改。</p>}
      {error !== '' && <p className={css.error} role="alert">{error}</p>}
      <div className={css.actions}>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={close}>取消</Button>
        <Button type="submit" size="sm" variant="primary" disabled={busy}>{busy ? '正在保存…' : '保存'}</Button>
      </div>
    </form>
  </WorkbenchModal>
}
