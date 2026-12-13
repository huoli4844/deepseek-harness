/** A2UI 项目文件编辑表面的纯展示；沿用公共弹窗与表单样式，不访问网络。 */
/* oxlint-disable @stylistic/max-len */
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives/client'
import documentTemplate from '../../../business-forms/templates/project-document.v1.json' with { type: 'json' }
import type { DocumentOption, DocumentView } from '../../../business-forms/project-document-model.ts'
import type { WorkbenchT } from '../../app/page-api.ts'
import { BusinessFormModal } from '../../shared/BusinessFormModal.tsx'
import type { documentControls } from './viewmodel.ts'
import fields from '../business-forms/business-forms.module.css'
import css from '../business-modules/equipment-ledger.module.css'
import shared from '../business-modules/business-modules.module.css'
import local from './project-document.module.css'

/** 展示字段来源、生成结果、原生保存和独立上传确认，处理期间禁止关闭。 */
export function DocumentEditor({ job, values, name, collections, collection, directory, preview, error, notice, busy, controls, t, change, action }: {
  readonly job: DocumentView
  readonly values: Readonly<Record<string, string>>
  readonly name: string
  readonly collections: readonly DocumentOption[]
  readonly collection: string
  readonly directory: string
  readonly preview: string
  readonly error: string
  readonly notice: string
  readonly busy: boolean
  readonly controls: ReturnType<typeof documentControls>
  readonly t: WorkbenchT
  readonly change: (key: string, value: string) => void
  readonly action: (action: 'generate' | 'save' | 'upload' | 'preview' | 'close') => void
}) {
  return <BusinessFormModal open maxWidth={documentTemplate.editorMaxWidthCssPx} title={t('projectDocument.title')} closeLabel={t('projectDocument.close')}
    onClose={busy ? () => {} : () => { action('close') }} footer={<div className={shared.businessModuleActions}>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => { action('close') }}>
        {t(job.stage === 'uploaded' ? 'projectDocument.finish' : 'projectDocument.close')}</Button>
      {job.stage !== 'uploaded' && <>
        <Button size="sm" variant="outline" disabled={busy || !controls.canGenerate} onClick={() => { action('generate') }}>{t('projectDocument.generate')}</Button>
        <Button size="sm" variant="primary" disabled={busy || !collection || !controls.canUpload} onClick={() => { action('upload') }}>{t('projectDocument.upload')}</Button>
      </>}
    </div>}>
    <p>{job.project.name} · {job.template.name}</p>
    {job.stage === 'failed' && <p role="status">{t('projectDocument.recovery')}</p>}
    {job.stage === 'uncertain' && <p className={shared.businessModuleFormError} role="alert">{t('projectDocument.error.uncertain')}</p>}
    <label className={fields.field}><span>{t('projectDocument.fileName')}</span>
      <Input value={name} disabled={busy || controls.locked} onChange={(event) => { change('fileName', event.currentTarget.value) }} /></label>
    {job.template.slots.map((slot, index) => <label key={slot.key} className={fields.field}>
      <span>{slot.label}</span>
      <textarea rows={3} value={values[slot.key] ?? ''} maxLength={20_000} data-modal-autofocus={index === 0 || undefined}
        disabled={busy || controls.locked} onChange={(event) => { change(slot.key, event.currentTarget.value) }} />
      <small>{t('projectDocument.source')}: {values[slot.key] !== job.values[slot.key] ? t('projectDocument.sourceEdited')
        : job.sources[slot.key] === 'user' ? t('projectDocument.sourceEdited')
          : job.sources[slot.key] === 'project' ? t('projectDocument.sourceProject') : job.sources[slot.key] || t('projectDocument.sourceReview')}</small>
    </label>)}
    {controls.canUseFile && <section>
      <p role="status">{t(job.stage === 'uploaded' ? 'projectDocument.uploaded' : 'projectDocument.generated')}</p>
      <div className={shared.businessModuleActions}>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => { action('preview') }}>{t('projectDocument.preview')}</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => { action('save') }}>{t('projectDocument.save')}</Button>
      </div>
    </section>}
    {preview && !controls.dirty && <iframe className={local.preview} src={preview} title={t('projectDocument.preview')} sandbox="allow-same-origin" />}
    {job.stage !== 'uploaded' && <div className={css.recordForm}>
      <label><span>{t('projectDocument.destination')}</span><select value={collection} disabled={busy || Boolean(job.fileId)}
        onChange={(event) => { change('collection', event.currentTarget.value) }}>
        <option value="">{t('projectDocument.select')}</option>
        {collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label><span>{t('projectDocument.directory')}</span><Input value={directory} disabled={busy || Boolean(job.fileId)}
        onChange={(event) => { change('directory', event.currentTarget.value) }} /></label>
    </div>}
    {busy && <p role="status">{t('projectDocument.busy')}</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p className={shared.businessModuleFormError} role="alert">{error}</p>}
  </BusinessFormModal>
}
