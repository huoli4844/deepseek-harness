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
export function ImportDialog({ view, page, sort, sheet, header, groupColumn, error, busy, editing, edits, t, file, layout,
  planSelection, selectPlan, applyPlan,
  applyGroup, selectGroup, mapping,
  selectLayout, changeStep, moveStep, includeRow, allowCachedFormulas, changeCachedFormulas,
  edit, saveEdit, changeEdit, cancelEdit, submit, cancel, close, navigate, setSort }: {
  readonly view: ImportView
  readonly page: ReturnType<typeof importPage>
  readonly sort: { readonly key: string; readonly direction: 'asc' | 'desc' }
  readonly sheet: number
  readonly header: number
  readonly groupColumn: number
  readonly planSelection: readonly number[]
  readonly selectPlan: (indices: readonly number[]) => void
  readonly applyPlan: () => void
  readonly error: string
  readonly busy: boolean
  readonly editing: ImportRow | undefined
  readonly edits: Readonly<Record<string, string>>
  readonly t: WorkbenchT
  readonly file: (file: File) => void
  readonly layout: () => void
  readonly applyGroup: () => void
  readonly selectGroup: (column: number) => void
  readonly mapping: (key: string, column: number) => void
  readonly selectLayout: (key: 'sheet' | 'header', value: number) => void
  readonly changeStep: (index: number) => void
  readonly moveStep: (index: number, direction: 'up' | 'down') => void
  readonly includeRow: (row: ImportRow, included: boolean) => void
  readonly allowCachedFormulas: boolean
  readonly changeCachedFormulas: (value: boolean) => void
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
  const lockedRange = view.steps?.some(step => step.success > 0 || step.uncertain > 0)
    ?? (view.counts.success > 0 || view.counts.uncertain > 0)
  const processing = busy || view.running
  const selected = view.selected ?? view.total
  const complete = selected > 0 && view.counts.success === selected
  const workflowComplete = view.steps?.every(step => step.selected > 0 && step.success === step.selected) ?? complete
  const stepCount = view.steps?.length ?? 0
  const prerequisite = view.steps?.slice(0, view.activeStep ?? 0).some(step => step.selected === 0 || step.success !== step.selected) ?? false
  const failures = importFailureReasons(view.rows)
  const columns = [{ key: 'row', label: t('batch.row'), width: 96 },
    { key: 'included', label: t('batch.included'), sortable: false, width: 100 },
    ...view.fields.map(def => ({ key: def.key, label: def.label + (def.required ? ' *' : ''), width: 160 })),
    { key: 'state', label: t('batch.state'), sortable: false }, { key: 'error', label: t('batch.error'), sortable: false, width: 220 }]
  const labels = { pending: 'batch.pending', success: 'batch.success', failed: 'batch.failed', uncertain: 'batch.uncertain', sending: 'batch.sending' } as const
  const rows = page.rows.map((row) => {
    const content = importContent(view, row)
    const problems = page.problems.get(row.id)
    let explanation = ''
    if (problems?.includes('group')) explanation = t('batch.groupMissing')
    else if (problems?.includes('groupDuplicate')) explanation = t('batch.groupDuplicate')
    else if (problems?.includes('duplicate')) explanation = t('batch.duplicate')
    else if (problems?.length) explanation = t('batch.invalid', {
      fields: problems.map(key => view.fields.find(def => def.key === key)?.label ?? key).join(', '),
    })
    else if (row.error === 'uncertain') explanation = t('batch.uncertain')
    else if (row.error === 'access') explanation = t('batch.error.access')
    else if (row.error) explanation = importFailureDetail(row.error) || t('batch.failureUnknown')
    return { key: row.id, cells: { ...Object.fromEntries(view.fields.map(def => [def.key, def.options?.find(option => option.value === content[def.key])?.label ?? content[def.key]])),
      row: row.sourceRow, included: t(row.included === false ? 'batch.excluded' : 'batch.included'),
      state: t(labels[row.state]), error: explanation } }
  })
  return <BusinessFormModal open title={`${t('batch.title')} · ${view.title}`} maxWidth={batchTemplate.maxWidthCssPx} contentClassName={local.content ?? ''} closeLabel={t('batch.close')}
    onClose={processing ? () => {} : close} footer={<div className={shared.businessModuleActions}>
      {editing ? <>
        <Button size="sm" variant="outline" disabled={processing} onClick={cancelEdit}>{t('batch.back')}</Button>
        <Button size="sm" variant="primary" disabled={processing} onClick={saveEdit}>{t('batch.save')}</Button>
      </> : <>
        <Button size="sm" variant="outline" disabled={processing} onClick={close}>{t(workflowComplete ? 'batch.finish' : 'batch.close')}</Button>
        {view.running ? <Button size="sm" variant="outline" disabled={busy} onClick={cancel}>{t('batch.cancel')}</Button>
          : !complete && <Button size="sm" variant="primary" disabled={processing || prerequisite || view.fields.length === 0 || !view.rows.some(row => row.included !== false && (row.state === 'pending' || row.state === 'failed')) || page.problems.size > 0}
            onClick={submit}>{t('batch.confirm')}</Button>}
      </>}
    </div>}>
    {view.steps && <div className={local.steps} role="tablist" aria-label={t('batch.steps')}>
      {view.steps.map((step, index) => <div className={local.step} key={`${step.title}:${index}`}>
        <Button size="sm" variant={index === view.activeStep ? 'primary' : 'outline'} role="tab"
          aria-selected={index === view.activeStep} disabled={processing} onClick={() => { changeStep(index) }}>
          {index + 1}. {step.title} · {step.success}/{step.selected}
        </Button>
        <Button size="sm" variant="outline" disabled={processing || lockedRange || index === 0} aria-label={`${t('batch.moveUp')} ${step.title}`}
          onClick={() => { moveStep(index, 'up') }}>↑</Button>
        <Button size="sm" variant="outline" disabled={processing || lockedRange || index === stepCount - 1} aria-label={`${t('batch.moveDown')} ${step.title}`}
          onClick={() => { moveStep(index, 'down') }}>↓</Button>
      </div>)}
    </div>}
    {prerequisite && <p role="status">{t('batch.prerequisite')}</p>}
    {view.steps && <p>{t('batch.manualLink')}</p>}
    {view.plan && view.plan.length > 0 && !lockedRange && <section className={local.plan} aria-label={t('batch.planTitle')}>
      <strong>{t('batch.planTitle')}</strong>
      <p>{t('batch.planHint')}</p>
      {view.plan.map((candidate, index) => <label key={`${candidate.title}:${index}`} className={local.planRow}>
        <input type="checkbox" checked={planSelection.includes(index)} disabled={processing}
          onChange={(event) => { selectPlan(event.currentTarget.checked
            ? [...planSelection, index] : planSelection.filter(value => value !== index)) }} />
        <span>{candidate.title} · {candidate.sheet} · {t('batch.planHeader', { row: candidate.header })}</span>
        <small>{t('batch.planMatched', { fields: candidate.matched.join('、') })}</small>
        {candidate.missing.length > 0 && <small>{t('batch.planMissing', { fields: candidate.missing.join('、') })}</small>}
        {candidate.references.length > 0 && <small>{t('batch.planReferences', { fields: candidate.references.join('、') })}</small>}
      </label>)}
      <Button size="sm" variant="outline" disabled={processing || planSelection.length === 0 || planSelection.length > 8}
        onClick={applyPlan}>{t('batch.planApply')}</Button>
    </section>}
    <p>{t('batch.readOnly')}</p>
    {view.formulaCount ? <p role="status">{t('batch.cachedFormulaCount', { count: view.formulaCount })}</p> : null}
    <p>{t('batch.scope', { total: view.total, selected, excluded: view.total - selected })}</p>
    <p role="status">{t('batch.summary', { total: selected, success: view.counts.success, last: view.lastSuccess,
      failed: view.counts.failed, uncertain: view.counts.uncertain, pending: view.counts.pending })}</p>
    {complete && <p role="status">{t('batch.completed')}</p>}
    {error && <p className={shared.businessModuleFormError} role="alert">{error}</p>}
    {failures.length > 0 && <div className={shared.businessModuleFormError} role="alert">
      <strong>{t('batch.failureSummary')}</strong>
      {failures.map(failure => <p key={failure.reason}>{t('batch.failureCount', { count: failure.count })}：{failure.reason || t('batch.failureUnknown')}（{t('batch.failureRows', { rows: failure.rows.join('、') })}）</p>)}
    </div>}
    {editing ? <DynamicRecordFields fields={view.fields} content={edits} invalid={[]} disabled={processing} t={t} change={changeEdit} /> : <>
      <div className={`${css.recordForm} ${local.controls}`}>
        <label><input type="checkbox" checked={allowCachedFormulas} disabled={processing || lockedRange}
          onChange={(event) => { changeCachedFormulas(event.currentTarget.checked) }} />{t('batch.allowCachedFormulas')}</label>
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
      {view.columns.length > 0 && <div className={`${css.recordForm} ${local.controls}`}>
        <label><span>{t('batch.groupColumn')}</span><select value={groupColumn} disabled={processing || lockedRange}
          onChange={(event) => { selectGroup(Number(event.currentTarget.value)) }}>
          <option value={-1}>{t('batch.groupChoose')}</option>
          {view.columns.map((name, index) => <option key={index} value={index}>{index + 1}: {name}</option>)}
        </select></label>
        <Button size="sm" variant="outline" disabled={processing || lockedRange || groupColumn < 0}
          onClick={applyGroup}>{t('batch.groupApply')}</Button>
        {view.groupColumn !== undefined && <span>{t('batch.groupApplied')}</span>}
      </div>}
      {page.problems.size > 0 && <p role="alert">{t('batch.validation', { count: page.problems.size })}</p>}
      {view.columns.length > 0 && <div className={local.tableArea}><ArchiveTable columns={columns} rows={rows} sort={sort} onSort={setSort} actionsLabel={t('batch.actions')}
        headerRow={<tr className={local.mapping}><td /><td />{view.fields.map(def => <td key={def.key}>
          <select aria-label={def.label} title={def.label} value={view.mapping[def.key] ?? -1} disabled={processing}
            onChange={(event) => { mapping(def.key, Number(event.currentTarget.value)) }}>
            <option value={-1}>{t('batch.unmapped')}</option>
            {view.columns.map((column, index) => <option key={index} value={index}>{index + 1}: {column}</option>)}
          </select></td>)}<td /><td /><td className={table.actionCell} /></tr>}
        renderActions={(key) => {
          const row = page.rows.find(row => row.id === key)
          return row && <><Tooltip label={t(row.included === false ? 'batch.include' : 'batch.exclude')} side="top" portal>
            <Button size="sm" variant="outline" disabled={processing || row.state === 'uncertain' || row.state === 'sending'}
              onClick={() => { includeRow(row, row.included === false) }}>
              {t(row.included === false ? 'batch.include' : 'batch.exclude')}
            </Button>
          </Tooltip><Tooltip label={t('batch.edit')} side="top" portal>
            <Button size="sm" variant="toolbar" icon={<IconEditOutlineRegular size={16} />} aria-label={t('batch.edit')}
              disabled={processing || row.state === 'uncertain' || row.state === 'sending'} onClick={() => { edit(row) }} />
          </Tooltip></>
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
