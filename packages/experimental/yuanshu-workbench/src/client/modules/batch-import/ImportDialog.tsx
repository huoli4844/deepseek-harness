/** A2UI 批量映射表面的纯展示；复用平台弹窗和表格，不执行文件或业务 I/O。 */
/* oxlint-disable @stylistic/max-len */
import batchTemplate from '../../../business-forms/templates/batch-import.v1.json' with { type: 'json' }
import { Button, Input, IconEditOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { BusinessFormModal } from '../../shared/BusinessFormModal.tsx'
import { ArchiveTable } from '../../shared/ArchiveTable.tsx'
import type { WorkbenchT } from '../../app/page-api.ts'
import { importContent, type ImportRow, type ImportView } from '../../../business-forms/batch-import.ts'
import { importFailureDetail, importFailureReasons, type importPage } from './viewmodel.ts'
import { DynamicRecordFields } from '../business-forms/DynamicRecordFields.tsx'
import css from '../business-modules/equipment-ledger.module.css'
import shared from '../business-modules/business-modules.module.css'
import table from '../../shared/table.module.css'
import local from './batch-import.module.css'

/** 表格映射第二行位于正式字段标题之下，成功记录仅从副本中移除。 */
export function ImportDialog({ view, page, sort, sheet, header, error, busy, editing, edits, t, file, layout, mapping,
  selectLayout, edit, saveEdit, changeEdit, cancelEdit, submit, cancel, close, navigate, setSort }: {
  readonly view: ImportView
  readonly page: ReturnType<typeof importPage>
  readonly sort: { readonly key: string; readonly direction: 'asc' | 'desc' }
  readonly sheet: number
  readonly header: number
  readonly error: string
  readonly busy: boolean
  readonly editing: ImportRow | undefined
  readonly edits: Readonly<Record<string, string>>
  readonly t: WorkbenchT
  readonly file: (file: File) => void
  readonly layout: () => void
  readonly mapping: (key: string, column: number) => void
  readonly selectLayout: (key: 'sheet' | 'header', value: number) => void
  readonly edit: (row: ImportRow) => void
  readonly saveEdit: () => void
  readonly changeEdit: (key: string, value: string) => void
  readonly cancelEdit: () => void
  readonly submit: () => void
  readonly cancel: () => void
  readonly close: () => void
  readonly navigate: (page: number) => void
  readonly setSort: (key: string) => void
}) {
  const lockedRange = view.counts.success > 0 || view.counts.uncertain > 0
  const processing = busy || view.running
  const complete = view.total > 0 && view.counts.success === view.total
  const failures = importFailureReasons(view.rows)
  const columns = [{ key: 'row', label: t('batch.row'), width: 96 }, ...view.fields.map(def => ({ key: def.key, label: def.label + (def.required ? ' *' : ''), width: 160 })),
    { key: 'state', label: t('batch.state'), sortable: false }, { key: 'error', label: t('batch.error'), sortable: false, width: 220 }]
  const labels = { pending: 'batch.pending', success: 'batch.success', failed: 'batch.failed', uncertain: 'batch.uncertain', sending: 'batch.sending' } as const
  const rows = page.rows.map((row) => {
    const content = importContent(view, row)
    const problems = page.problems.get(row.id)
    const explanation = problems?.includes('duplicate') ? t('batch.duplicate') : problems?.length
      ? t('batch.invalid', { fields: problems.map(key => view.fields.find(def => def.key === key)?.label ?? key).join(', ') })
      : row.error === 'uncertain' ? t('batch.uncertain') : row.error === 'access' ? t('batch.error.access')
        : row.error ? importFailureDetail(row.error) || t('batch.failureUnknown') : ''
    return { key: row.id, cells: { ...Object.fromEntries(view.fields.map(def => [def.key, def.options?.find(option => option.value === content[def.key])?.label ?? content[def.key]])),
      row: row.sourceRow, state: t(labels[row.state]), error: explanation } }
  })
  return <BusinessFormModal open title={`${t('batch.title')} · ${view.title}`} maxWidth={batchTemplate.maxWidthCssPx} contentClassName={local.content ?? ''} closeLabel={t('batch.close')}
    onClose={processing ? () => {} : close} footer={<div className={shared.businessModuleActions}>
      {editing ? <>
        <Button size="sm" variant="outline" disabled={processing} onClick={cancelEdit}>{t('batch.back')}</Button>
        <Button size="sm" variant="primary" disabled={processing} onClick={saveEdit}>{t('batch.save')}</Button>
      </> : <>
        <Button size="sm" variant="outline" disabled={processing} onClick={close}>{t(complete ? 'batch.finish' : 'batch.close')}</Button>
        {view.running ? <Button size="sm" variant="outline" disabled={busy} onClick={cancel}>{t('batch.cancel')}</Button>
          : !complete && <Button size="sm" variant="primary" disabled={processing || !view.rows.some(row => row.state === 'pending' || row.state === 'failed') || page.problems.size > 0}
            onClick={submit}>{t('batch.confirm')}</Button>}
      </>}
    </div>}>
    <p>{t('batch.readOnly')}</p>
    <p role="status">{t('batch.summary', { total: view.total, success: view.counts.success, last: view.lastSuccess,
      failed: view.counts.failed, uncertain: view.counts.uncertain, pending: view.counts.pending })}</p>
    {complete && <p role="status">{t('batch.completed')}</p>}
    {error && <p className={shared.businessModuleFormError} role="alert">{error}</p>}
    {failures.length > 0 && <div className={shared.businessModuleFormError} role="alert">
      <strong>{t('batch.failureSummary')}</strong>
      {failures.map(failure => <p key={failure.reason}>{t('batch.failureCount', { count: failure.count })}：{failure.reason || t('batch.failureUnknown')}（{t('batch.failureRows', { rows: failure.rows.join('、') })}）</p>)}
    </div>}
    {editing ? <DynamicRecordFields fields={view.fields} content={edits} invalid={[]} disabled={processing} t={t} change={changeEdit} /> : <>
      <div className={`${css.recordForm} ${local.controls}`}>
        <label><span>{t('batch.file')}</span><input type="file" data-modal-autofocus accept=".xlsx,.xls,.csv" disabled={processing || lockedRange}
          onChange={(event) => { const selected = event.currentTarget.files?.[0]; if (selected) file(selected); event.currentTarget.value = '' }} /></label>
        <span>{view.fileName || t('batch.noFile')}</span>
        {view.sheets.length > 0 && <>
          <label><span>{t('batch.sheet')}</span><select value={sheet} disabled={processing || lockedRange}
            onChange={(event) => { selectLayout('sheet', Number(event.currentTarget.value)) }}>
            {view.sheets.map((name, index) => <option key={index} value={index}>{name}</option>)}</select></label>
          <label><span>{t('batch.header')}</span><Input type="number" min={1} max={50} value={header + 1} disabled={processing || lockedRange}
            onChange={(event) => { selectLayout('header', Number(event.currentTarget.value) - 1) }} /></label>
          <Button size="sm" variant="outline" disabled={processing || lockedRange} onClick={layout}>{t('batch.applyLayout')}</Button>
        </>}
      </div>
      <p>{t('batch.noDuplicateCheck')}</p>
      {page.problems.size > 0 && <p role="alert">{t('batch.validation', { count: page.problems.size })}</p>}
      {view.columns.length > 0 && <div className={local.tableArea}><ArchiveTable columns={columns} rows={rows} sort={sort} onSort={setSort} actionsLabel={t('batch.actions')}
        headerRow={<tr className={local.mapping}><td />{view.fields.map(def => <td key={def.key}>
          <select aria-label={def.label} title={def.label} value={view.mapping[def.key] ?? -1} disabled={processing}
            onChange={(event) => { mapping(def.key, Number(event.currentTarget.value)) }}>
            <option value={-1}>{t('batch.unmapped')}</option>
            {view.columns.map((column, index) => <option key={index} value={index}>{index + 1}: {column}</option>)}
          </select></td>)}<td /><td /><td className={table.actionCell} /></tr>}
        renderActions={(key) => {
          const row = page.rows.find(row => row.id === key)
          return row && <Tooltip label={t('batch.edit')} side="top" portal>
            <Button size="sm" variant="toolbar" icon={<IconEditOutlineRegular size={16} />} aria-label={t('batch.edit')}
              disabled={processing || row.state === 'uncertain' || row.state === 'sending'} onClick={() => { edit(row) }} />
          </Tooltip>
        }} /></div>}
      <div className={shared.businessModuleActions}>
        <Button size="sm" variant="outline" disabled={page.page === 1} onClick={() => { navigate(page.page - 1) }}>{t('batch.previous')}</Button>
        {page.pageNumbers.map(number => <Button key={number} size="sm" variant={number === page.page ? 'primary' : 'outline'} onClick={() => { navigate(number) }}>{number}</Button>)}
        <span>{t('batch.page', { page: page.page, pages: page.pages })}</span>
        <Button size="sm" variant="outline" disabled={page.page >= page.pages} onClick={() => { navigate(page.page + 1) }}>{t('batch.next')}</Button>
        <Input type="number" min={1} max={page.pages} aria-label={t('batch.goto')} value={page.page}
          onChange={(event) => { const value = Number(event.currentTarget.value); if (value >= 1 && value <= page.pages) navigate(value) }} />
      </div>
    </>}
  </BusinessFormModal>
}
