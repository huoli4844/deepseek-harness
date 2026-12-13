/** 同表删除确认窗口，在本次查询快照中选择记录，逐条消费受保护的人工回执。 */
import { useEffect, useRef, useState } from 'react'
import { Button, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular, IconDownloadOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import { BusinessFormModal } from '../../shared/BusinessFormModal.tsx'
import type { RecordChangeDraft } from '../../../business-forms/record-change.ts'
import { BusinessFormError, createCredentialGuard, submitRecordChange } from './source.ts'
import { exportDeleteSheet, matchDeleteSheet } from './project-delete-sheet.ts'
import template from '../../../business-forms/templates/batch-delete.v1.json' with { type: 'json' }
import css from './batch-delete.module.css'
import shared from '../business-modules/business-modules.module.css'

/** 选择与执行使用同一批草稿；刷新只恢复已核实的结果，不自动继续删除。 */
export function BatchDeleteDialog({ draft, session, t, onClose }: {
  readonly draft: RecordChangeDraft
  readonly session: string
  readonly t: WorkbenchT
  readonly onClose: () => void
}) {
  const rows = draft.rows ?? []
  const [page, setPage] = useState(1)
  const pages = Math.ceil(rows.length / template.pageSize)
  const pageRows = rows.slice((page - 1) * template.pageSize, page * template.pageSize)
  const [selected, select] = useState<string[]>(() =>
    rows.filter(row => !row.blocked && !row.completed && !row.uncertain).map(row => row.id))
  const [status, setStatus] = useState<Record<string, 'deleted' | 'uncertain' | 'rejected' | 'changed'>>({})
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const active = useRef(true)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  const [account] = useState(createCredentialGuard)
  const result = (row: typeof rows[number]) => row.completed ? 'deleted' : row.uncertain ? 'uncertain' : status[row.id]
  const available = rows.filter(row => !row.blocked && !result(row))
  const targets = available.filter(row => selected.includes(row.id))
  const fileInput = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')
  async function spreadsheet(file?: File) {
    if (lock.current || !account()) return
    lock.current = true
    setBusy(true)
    setNotice('')
    if (file) select([])
    try {
      if (file) {
        const ids = await matchDeleteSheet(file, available, t)
        if (active.current && account()) {
          select(ids)
          setNotice(t('batchDelete.matched', { count: ids.length }))
        }
      } else {
        await exportDeleteSheet(rows, new Set(available.map(row => row.id)), t)
      }
    } catch (error) {
      const fallback = t(file ? 'batchDelete.invalid' : 'batchDelete.downloadFailed')
      setNotice(file && error instanceof Error && error.message !== fallback ? fallback + ' ' + error.message : fallback)
    } finally { lock.current = false; setBusy(false) }
  }
  async function run() {
    if (lock.current || !account()) return
    lock.current = true
    setBusy(true)
    try {
      for (const row of targets) {
        if (!active.current || !account()) break
        try {
          await submitRecordChange(session, row.id, undefined, AbortSignal.timeout(32_000))
          setStatus(old => ({ ...old, [row.id]: 'deleted' }))
        } catch (error) {
          const failure = error instanceof BusinessFormError && error.status < 500
            ? error.status === 412 ? 'changed' : 'rejected' : 'uncertain'
          setPage(Math.floor(rows.indexOf(row) / template.pageSize) + 1)
          setStatus(old => ({ ...old, [row.id]: failure }))
          break
        }
      }
    } finally { lock.current = false; setBusy(false) }
  }
  return <BusinessFormModal open title={draft.title} tone="warning" closeLabel={t('equipment.cancel')}
    contentClassName={css.content ?? ''} maxWidth={template.maxWidthCssPx} onClose={busy ? () => {} : onClose} footer={<div className={css.footer}>
      {pages > 1 && <nav className={css.pager} aria-label={t('batchDelete.pages')}>
        <Button size="sm" variant="outline" icon={<IconChevronLeftOutlineRegular size={16} />}
          title={t('batch.previous')} aria-label={t('batch.previous')} disabled={page === 1} onClick={() => { setPage(page - 1) }} />
        <span aria-live="polite">{t('batch.page', { page, pages })}</span>
        <Button size="sm" variant="outline" icon={<IconChevronRightOutlineRegular size={16} />}
          title={t('batch.next')} aria-label={t('batch.next')} disabled={page === pages} onClick={() => { setPage(page + 1) }} />
      </nav>}
      <div className={shared.businessModuleActions}>
        <Button size="sm" variant="outline" data-modal-autofocus disabled={busy} onClick={onClose}>{t('batchDelete.close')}</Button>
        <Button size="sm" variant="primary" disabled={busy || !targets.length} onClick={() => { void run() }}>
          {busy ? t('equipment.intake.pending') : t('batchDelete.confirm', { count: targets.length })}
        </Button></div></div>}>
    <p>{t('recordChange.deleteWarning')}</p>
    {rows.length > 0 && rows.every(row => row.projectCode) && <div className={shared.businessModuleActions}>
      <Button size="sm" variant="outline" icon={<IconDownloadOutlineRegular />} disabled={busy}
        onClick={() => { void spreadsheet() }}>{t('batchDelete.export')}</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}>{t('batchDelete.import')}</Button>
      <input hidden type="file" accept=".xlsx,.xls" ref={fileInput} aria-label={t('batchDelete.import')} onChange={(event) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void spreadsheet(file)
      }} />
    </div>}
    {notice && <p role="status">{notice}</p>}
    <label><input type="checkbox" disabled={busy || !available.length}
      checked={available.length > 0 && targets.length === available.length}
      onChange={(e) =>{  select(e.currentTarget.checked ? available.map(row => row.id) : []) }} />{t('batchDelete.all', { count: rows.length })}</label>
    <div key={page} className={css.list} tabIndex={0} role="region" aria-label={t('batchDelete.pages')}>
      {pageRows.map((row) => {
        const state = result(row)
        return <p key={row.id}><label><input type="checkbox" disabled={busy || row.blocked || !!state} checked={!state && selected.includes(row.id)}
          onChange={(e) => { const checked = e.currentTarget.checked
            select(old => checked ? [...old, row.id] : old.filter(id => id !== row.id)) }} />{row.target}</label>
        {row.impact?.map((line, index) => <small key={index}><br />{line}</small>)}
        {state && <span role="status"> · {t(`recordChange.${state}`)}</span>}</p>
      })}
    </div>
  </BusinessFormModal>
}
