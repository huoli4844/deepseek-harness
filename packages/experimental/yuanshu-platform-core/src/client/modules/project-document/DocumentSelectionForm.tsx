/** A2UI 模板选择表面的纯展示组件；只消费已授权选项，不请求网络。 */
/* oxlint-disable @stylistic/max-len */
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives/client'
import documentTemplate from '../../../business-forms/templates/project-document.v1.json' with { type: 'json' }
import type { WorkbenchT } from '../../app/page-api.ts'
import type { DocumentSelection } from '../../../business-forms/project-document.ts'
import type { DocumentOption } from '../../../business-forms/project-document-model.ts'
import { BusinessFormModal } from '../../shared/BusinessFormModal.tsx'
import css from '../business-modules/equipment-ledger.module.css'
import shared from '../business-modules/business-modules.module.css'

/** 选择项目、模板和后台搜索条件，窄屏沿用公共字段布局。 */
export function DocumentSelectionForm({ selection, templates, project, collection, keyword, template, page, total, busy, error, t, change, search, prepare, close }: {
  readonly selection: DocumentSelection
  readonly templates: readonly DocumentOption[]
  readonly project: string
  readonly collection: string
  readonly keyword: string
  readonly template: string
  readonly page: number
  readonly total: number
  readonly busy: boolean
  readonly error: string
  readonly t: WorkbenchT
  readonly change: (key: 'project' | 'collection' | 'keyword' | 'template', value: string) => void
  readonly search: (page: number) => void
  readonly prepare: () => void
  readonly close: () => void
}) {
  return <BusinessFormModal open maxWidth={documentTemplate.selectorMaxWidthCssPx} title={t('projectDocument.title')} closeLabel={t('projectDocument.cancel')}
    onClose={busy ? () => {} : close} footer={<div className={shared.businessModuleActions}>
      <Button size="sm" variant="outline" disabled={busy} onClick={close}>{t('projectDocument.cancel')}</Button>
      <Button size="sm" variant="primary" disabled={busy || !project || !template} onClick={prepare}>
        {t(busy ? 'projectDocument.busy' : 'projectDocument.prepare')}</Button>
    </div>}>
    <p>{t('projectDocument.instructions')}</p>
    <div className={css.recordForm}>
      <label><span>{t('projectDocument.project')}</span><select value={project} disabled={busy} data-modal-autofocus
        onChange={(event) => { change('project', event.currentTarget.value) }}>
        <option value="">{t('projectDocument.select')}</option>
        {selection.projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label><span>{t('projectDocument.collection')}</span><select value={collection} disabled={busy}
        onChange={(event) => { change('collection', event.currentTarget.value) }}>
        <option value="">{t('projectDocument.select')}</option>
        {selection.collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label><span>{t('projectDocument.keyword')}</span><Input value={keyword} disabled={busy}
        onChange={(event) => { change('keyword', event.currentTarget.value) }} /></label>
      <Button size="sm" variant="outline" disabled={busy || !collection} onClick={() => { search(1) }}>{t('projectDocument.search')}</Button>
      <label className={css.recordFormWide}><span>{t('projectDocument.template')}</span>
        <select value={template} disabled={busy} onChange={(event) => { change('template', event.currentTarget.value) }}>
          <option value="">{t('projectDocument.select')}</option>
          {templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
    </div>
    {templates.length === 0 && <p>{t('projectDocument.empty')}</p>}
    <div className={shared.businessModuleActions}>
      <Button size="sm" variant="outline" disabled={busy || page <= 1} onClick={() => { search(page - 1) }}>{t('projectDocument.previous')}</Button>
      <span>{t('projectDocument.page', { page })}</span>
      <Button size="sm" variant="outline" disabled={busy || page * 20 >= total} onClick={() => { search(page + 1) }}>{t('projectDocument.next')}</Button>
    </div>
    {error && <p className={shared.businessModuleFormError} role="alert">{error}</p>}
  </BusinessFormModal>
}
