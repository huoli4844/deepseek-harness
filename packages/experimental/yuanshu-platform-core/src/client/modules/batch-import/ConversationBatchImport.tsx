/** 批量导入对话容器；上传原件副本、轮询进度和编排人工动作，不直接调用后台业务 API。 */
/* oxlint-disable react-perf/jsx-no-new-function-as-prop -- 批量导入表格的事件处理器需要捕获当前导入视图。 */
import { useEffect, useRef, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { ImportError, importContent, type ImportRow, type ImportView } from '../../../business-forms/batch-import.ts'
import { useConversationPoll } from '../business-forms/conversation-poll.ts'
import { createCredentialGuard } from '../business-forms/source.ts'
import { importAction, pendingImport, uploadImportFile } from './source.ts'
import { importErrorKey, importPage } from './viewmodel.ts'
import { ImportDialog } from './ImportDialog.tsx'

/** 原生与嵌入式对话共用；账号切换清空投影，不自动确认任何行。 */
export function ConversationBatchImport({ session, t }: { readonly session: string; readonly t: WorkbenchT }) {
  const [view, setView] = useState<ImportView | null>(null)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'row', direction: 'asc' })
  const [sheet, setSheet] = useState(0), [header, setHeader] = useState(0)
  const [groupColumn, setGroupColumn] = useState(-1)
  const [editing, setEditing] = useState<ImportRow>(), [edits, setEdits] = useState<Readonly<Record<string, string>>>({})
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [allowCachedFormulas, setAllowCachedFormulas] = useState(false)
  const [planSelection, setPlanSelection] = useState<readonly number[]>([])
  const inFlight = useRef(false), shown = useRef(''), dismissed = useRef(''), shownStep = useRef<number | undefined>(undefined)
  const planFile = useRef('')
  const lifetime = useRef<AbortController>(undefined)
  const [sameAccount] = useState(createCredentialGuard)
  const accept = (next: ImportView) => {
    if (planFile.current !== `${next.id}:${next.fileName}` && next.plan) {
      planFile.current = `${next.id}:${next.fileName}`
      setPlanSelection(next.plan.flatMap((candidate, index) => candidate.current ? [index] : []))
    }
    if (shown.current !== next.id || shownStep.current !== next.activeStep) {
      shown.current = next.id; shownStep.current = next.activeStep
      setPage(1); setEditing(undefined); setSheet(next.sheet); setHeader(next.header)
      setGroupColumn(next.groupColumn ?? -1)
    }
    if (next.error) setError(t(importErrorKey(new ImportError(400, next.error))))
    setView(next)
  }
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => { controller.abort() }
  }, [session])
  useConversationPoll(async (signal) => {
    if (!sameAccount()) { setView(null); return false }
    if (inFlight.current) return true
    try {
      const next = await pendingImport(session, AbortSignal.any([signal, AbortSignal.timeout(8000)]))
      if (!signal.aborted && sameAccount() && next && next.id !== dismissed.current) accept(next)
      return true
    } catch (failure) {
      if (!signal.aborted && shown.current) setError(t(importErrorKey(failure)))
      throw failure
    }
  }, session, { taskId: 'batch-import', intervalMs: 1500, hiddenIntervalMs: 15_000 })
  async function run(action: (signal: AbortSignal) => Promise<ImportView>) {
    if (inFlight.current || !sameAccount()) return
    inFlight.current = true; setBusy(true); setError('')
    const signal = AbortSignal.any([lifetime.current?.signal ?? AbortSignal.timeout(30_000), AbortSignal.timeout(30_000)])
    try {
      const next = await action(signal)
      if (!signal.aborted && sameAccount() && next.id !== dismissed.current) accept(next)
    } catch (failure) {
      if (!lifetime.current?.signal.aborted && sameAccount()) setError(t(importErrorKey(failure)))
    } finally { inFlight.current = false; if (!lifetime.current?.signal.aborted) setBusy(false) }
  }
  if (!view) return null
  const command = (action: 'update' | 'submit' | 'cancel' | 'dismiss', payload: object = {}) => {
    void run(signal => importAction(session, view.id, action, payload, signal))
  }
  const close = () => {
    void run(async (signal) => {
      if (editing) {
        const updated = await importAction(session, view.id, 'update', {
          action: 'edit', row_id: editing.id, content: edits, revision: view.revision,
        }, signal)
        accept(updated)
        setEditing(undefined)
      }
      const next = await importAction(session, view.id, 'dismiss', {}, signal)
      dismissed.current = view.id; setView(null)
      return next
    })
  }
  return <ImportDialog view={view} page={importPage(view, page, sort)} sort={sort} sheet={sheet} header={header}
    planSelection={planSelection} selectPlan={setPlanSelection}
    applyPlan={() => { command('update', { action: 'plan', indices: planSelection, revision: view.revision }) }}
    groupColumn={groupColumn} selectGroup={setGroupColumn}
    error={error} busy={busy} editing={editing} edits={edits} t={t}
    allowCachedFormulas={allowCachedFormulas} changeCachedFormulas={setAllowCachedFormulas}
    file={(file) => { planFile.current = ''; setPlanSelection([])
      void run(signal => uploadImportFile(session, view.id, file, signal, allowCachedFormulas)) }}
    selectLayout={(key, value) => { if (key === 'sheet') setSheet(value); else setHeader(value) }}
    changeStep={(index) => { command('update', { action: 'step', index, revision: view.revision }) }}
    moveStep={(index, direction) => { command('update', { action: 'move', index, direction, revision: view.revision }) }}
    includeRow={(row, included) => { command('update', { action: 'include', row_id: row.id, included, revision: view.revision }) }}
    layout={() => { command('update', { action: 'layout', sheet, header, revision: view.revision }); setPage(1) }}
    applyGroup={() => { command('update', { action: 'group', column: groupColumn, revision: view.revision }); setPage(1) }}
    mapping={(key, column) => { command('update', { action: 'mapping', mapping: { ...view.mapping, [key]: column }, revision: view.revision }) }}
    edit={(row) => { setEditing(row); setEdits(importContent(view, row)) }}
    changeEdit={(key, value) => { setEdits(previous => ({ ...previous, [key]: value })) }}
    cancelEdit={() => { setEditing(undefined) }}
    saveEdit={() => {
      if (!editing) return
      void run(async (signal) => {
        const next = await importAction(session, view.id, 'update', { action: 'edit', row_id: editing.id, content: edits, revision: view.revision }, signal)
        setEditing(undefined)
        return next
      })
    }}
    submit={() => { command('submit', { revision: view.revision }); setPage(1) }}
    cancel={() => { command('cancel') }} close={close} navigate={setPage}
    setSort={(key) => { setSort(previous => ({ key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc' })); setPage(1) }} />
}
