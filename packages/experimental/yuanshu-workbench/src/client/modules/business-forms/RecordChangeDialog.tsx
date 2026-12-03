/** 对话内编辑与删除复核弹窗；仅用户按钮可调用同源人工提交路由。 */
import { useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import { BusinessFormModal } from '../../shared/BusinessFormModal.tsx'
import { dynamicPayload } from '../../../business-forms/dynamic-record.ts'
import type { RecordChangeDraft } from '../../../business-forms/record-change.ts'
import { CONFIRM_TEMPLATE, EDIT_TEMPLATE } from '../../../business-forms/templates/index.ts'
import { BusinessFormError, createCredentialGuard, submitRecordChange } from './source.ts'
import { DynamicRecordFields } from './DynamicRecordFields.tsx'
import shared from '../business-modules/business-modules.module.css'

/** 保留失败时的原表单，成功后展示明确回执状态。 */
export function RecordChangeDialog({ draft, session, t, onClose }: {
  readonly draft: RecordChangeDraft
  readonly session: string
  readonly t: WorkbenchT
  readonly onClose: () => void
}) {
  const [content, setContent] = useState(draft.content)
  const [completed, setCompleted] = useState(draft.completed === true)
  const [error, setError] = useState<string>()
  const [invalid, setInvalid] = useState<readonly string[]>([])
  const [saving, setSaving] = useState(false)
  const [sameAccount] = useState(createCredentialGuard)
  const inFlight = useRef(false)
  const changed = draft.fields.filter(def => content[def.key] !== draft.original[def.key])
  const frozen = draft.blocked === true || draft.uncertain === true || error === t('recordChange.uncertain') || error === t('recordChange.changed')
  const toneProps: { readonly tone?: 'warning' } = draft.kind === 'delete' ? { tone: 'warning' } : {}

  async function confirm(): Promise<void> {
    if (inFlight.current || completed || frozen || !sameAccount()) return
    if (draft.kind === 'edit') {
      const result = dynamicPayload(draft.fields, content)
      setInvalid(result.invalid)
      if (result.invalid.length || changed.length === 0) { setError(t('recordChange.invalid')); return }
    }
    inFlight.current = true
    setSaving(true)
    setError(undefined)
    try {
      await submitRecordChange(session, draft.id, draft.kind === 'edit' ? content : undefined, AbortSignal.timeout(32_000))
      if (sameAccount()) setCompleted(true)
    } catch (failure) {
      if (sameAccount()) setError(failure instanceof BusinessFormError && failure.status === 412
        ? t('recordChange.changed') : failure instanceof BusinessFormError && failure.status < 500
          ? t('recordChange.rejected') : t('recordChange.uncertain'))
    } finally { inFlight.current = false; setSaving(false) }
  }

  return <BusinessFormModal open title={t(draft.kind === 'delete' ? 'recordChange.deleteTitle' : 'recordChange.editTitle')}
    {...toneProps}
    closeLabel={t('equipment.cancel')} maxWidth={draft.kind === 'delete' ? CONFIRM_TEMPLATE.maxWidth : EDIT_TEMPLATE.maxWidth}
    onClose={saving || completed ? () => {} : onClose}
    footer={<div className={shared.businessModuleActions}>
      {!completed && <Button size="sm" variant="outline" data-modal-autofocus disabled={saving}
        onClick={onClose}>{t('equipment.cancel')}</Button>}
      <Button size="sm" variant="primary" disabled={saving || (!completed && frozen)}
        onClick={completed ? onClose : () => { void confirm() }}>
        {t(completed ? 'equipment.intake.confirm' : saving ? 'equipment.intake.pending'
          : draft.kind === 'delete' ? 'recordChange.confirmDelete' : 'recordChange.confirmEdit')}
      </Button>
    </div>}>
    <p>{t('recordChange.target', { target: draft.target })}</p>
    {completed ? <p role="status">{t(draft.kind === 'delete' ? 'recordChange.deleted' : 'recordChange.saved')}</p> : <>
      {draft.kind === 'delete' && <>
        <p>{t('recordChange.deleteWarning')}</p>
        {draft.impact?.map((line, index) => <p key={index}>{line}</p>)}
      </>}
      {draft.kind === 'edit' && <>
        <DynamicRecordFields fields={draft.fields} content={content} invalid={invalid} disabled={saving || frozen} t={t}
          change={(key, value) => { setContent(previous => ({ ...previous, [key]: value })) }} />
        <section aria-label={t('recordChange.changes')}>
          <strong>{t('recordChange.changes')}</strong>
          {changed.length === 0 ? <p>{t('recordChange.noChanges')}</p>
            : changed.map(def => <p key={def.key}>{def.label}: {draft.original[def.key] || '—'} → {content[def.key] || '—'}</p>)}
        </section>
      </>}
      {(draft.uncertain || error) && <p className={shared.businessModuleFormError} role="alert">
        {draft.uncertain ? t('recordChange.uncertain') : error}
      </p>}
    </>}
  </BusinessFormModal>
}
