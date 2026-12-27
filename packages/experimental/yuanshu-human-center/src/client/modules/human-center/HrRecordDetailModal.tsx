/** 人力单据详情弹窗：按单据标识或关键字读取单条记录，展示状态与字段，并支持编辑、状态流转与进入明细台账。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrRecordForm } from './HrRecordForm.tsx'
import { findHrRecordById } from './hr-derived-source.ts'
import { fetchHrRecordPage, updateHrRecord } from './hr-resource-source.ts'
import { hrStatusActions } from './hr-record-form-viewmodel.ts'
import { hrResourceCards } from './hr-resource-viewmodel.ts'
import { HR_RESOURCE_GROUPS } from './hr-resource-model.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import css from './hr-record-detail-modal.module.css'
import formCss from './hr-record-form.module.css'

const DETAIL_KEYWORD_PAGE_SIZE = 20

type DetailState = 'loading' | 'ready' | 'denied' | 'failure'

/** 待确认的状态流转目标。 */
interface DetailStatusTarget {
  readonly recordId: number | string
  readonly heading: string
  readonly value: string
  readonly label: string
}

function resourceLabelOf(resource: string, schema: HrResourceSchema | undefined): string {
  return HR_RESOURCE_GROUPS.flatMap(group => group.resources)
    .find(item => item.id === resource)?.label ?? schema?.title ?? '单据'
}

function recordKey(row: HrRecordRow, index: number): string {
  const id = row.id
  return String(typeof id === 'number' || typeof id === 'string' ? id : index)
}

function recordIdOf(row: HrRecordRow | undefined): number | string | undefined {
  const id = row?.id
  return typeof id === 'number' || typeof id === 'string' ? id : undefined
}

function savedRecordId(result: unknown): string | undefined {
  if (typeof result === 'number' || typeof result === 'string') return String(result)
  if (typeof result !== 'object' || result === null || Array.isArray(result)) return undefined
  const id = (result as Record<string, unknown>).id
  return typeof id === 'number' || typeof id === 'string' ? String(id) : undefined
}

async function loadDetailRows(resource: string, keyword: string, recordId: number | string | undefined,
  signal: AbortSignal): Promise<readonly HrRecordRow[]> {
  const trimmed = keyword.trim()
  if (trimmed !== '') {
    const page = await fetchHrRecordPage(resource, {
      page: 1, pageSize: DETAIL_KEYWORD_PAGE_SIZE, status: '', keyword: trimmed,
    }, signal)
    const exact = recordId === undefined ? undefined
      : page.items.find(row => String(row.id) === String(recordId))
    return exact === undefined ? page.items : [exact]
  }
  if (recordId !== undefined) {
    const row = await findHrRecordById(resource, recordId, signal)
    return row === undefined ? [] : [row]
  }
  return []
}

/**
 * 展示单条人力单据详情；关键字优先走列表检索，缺少关键字时按记录标识分页定位。
 * @param props - 单据资源、关键字、记录标识、schema 映射、关闭与进入台账回调。
 * @returns 单据详情弹窗。
 */
export function HrRecordDetailModal({ resource, keyword, recordId, schemaMap, onClose, onOpenLedger }: {
  readonly resource: string
  readonly keyword: string
  readonly recordId?: number | string | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly onClose: () => void
  /** 在明细台账中打开该单据资源。 */
  readonly onOpenLedger: (resource: string, keyword?: string) => void
}) {
  const [query, setQuery] = useState<{ readonly keyword: string; readonly recordId?: number | string | undefined }>(
    () => ({ keyword, recordId }),
  )
  const [state, setState] = useState<DetailState>('loading')
  const [rows, setRows] = useState<readonly HrRecordRow[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const [editorKey, setEditorKey] = useState<string>()
  const [statusTarget, setStatusTarget] = useState<DetailStatusTarget>()
  const [statusError, setStatusError] = useState('')
  const [statusBusy, setStatusBusy] = useState(false)
  const schema = schemaMap[resource]
  const title = resourceLabelOf(resource, schema)
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    setRows([])
    void loadDetailRows(resource, query.keyword, query.recordId, controller.signal).then((items) => {
      if (controller.signal.aborted) return
      setRows(items)
      setState('ready')
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      const denied = error instanceof BusinessReadError && (error.status === 401 || error.status === 403)
      setState(denied ? 'denied' : 'failure')
    })
    return () => { controller.abort() }
  }, [resource, query, attempt])
  const model = useMemo(() => hrResourceCards(schema, rows), [schema, rows])
  const selected = model.cards.find(card => String(card.key) === selectedKey) ?? model.cards[0]
  const selectedRow = selected === undefined ? undefined
    : rows.find((row, index) => recordKey(row, index) === String(selected.key))
  const selectedRecordId = recordIdOf(selectedRow)
  const statusActions = useMemo(() => schema === undefined || selectedRow === undefined
    || schema.statusField === undefined ? [] : hrStatusActions(schema, selectedRow), [schema, selectedRow])
  const canEdit = schema !== undefined && selectedRow !== undefined
  const reload = (): void => { setAttempt(value => value + 1) }
  const openEditor = useCallback((): void => { setNotice(''); setEditorKey(`edit-${String(Date.now())}`) }, [])
  const closeEditor = useCallback((): void => { setEditorKey(undefined) }, [])
  const handleSaved = useCallback((saved: unknown): void => {
    setEditorKey(undefined)
    const id = savedRecordId(saved) ?? selectedRecordId
    if (id !== undefined) {
      setQuery({ keyword: '', recordId: id })
      setSelectedKey('')
    }
    setNotice('记录已保存，单据详情已刷新。')
    setAttempt(value => value + 1)
  }, [selectedRecordId])
  const closeStatusAction = useCallback((): void => {
    if (!statusBusy) { setStatusTarget(undefined); setStatusError('') }
  }, [statusBusy])
  const confirmStatusAction = useCallback(async (): Promise<void> => {
    if (statusTarget === undefined || statusBusy || schema?.statusField === undefined) return
    setStatusBusy(true)
    setStatusError('')
    try {
      await updateHrRecord(resource, statusTarget.recordId, { [schema.statusField]: statusTarget.value },
        AbortSignal.timeout(30_000))
      setStatusTarget(undefined)
      setNotice(`状态已更新为「${statusTarget.label}」，单据详情已刷新。`)
      setAttempt(value => value + 1)
    } catch (failure) {
      setStatusError(failure instanceof Error && failure.message.trim() !== ''
        ? failure.message : '状态流转失败，请检查后重试。')
    } finally {
      setStatusBusy(false)
    }
  }, [statusTarget, statusBusy, schema, resource])
  const runStatusAction = useCallback((): void => { void confirmStatusAction() }, [confirmStatusAction])
  const ledgerKeyword = query.keyword !== '' ? query.keyword : keyword
  const openLedger = useCallback(() => { onOpenLedger(resource, ledgerKeyword) }, [onOpenLedger, resource, ledgerKeyword])
  return <>
    <WorkbenchModal open title={`${title}详情`} closeLabel="关闭" onClose={onClose} maxWidth={680}>
      <div className={css.root}>
        <header className={css.header}>
          <div className={css.headerMain}>
            <div>
              <h2>{selected?.heading ?? title}</h2>
              <p>{title}{selected?.statusLabel === undefined ? '' : ` · ${selected.statusLabel}`}</p>
            </div>
            {canEdit && <div className={css.headerActions}>
              <Button type="button" size="sm" variant="outline" onClick={openEditor}>编辑</Button>
            </div>}
          </div>
          {model.cards.length > 1 && <div className={css.matches} role="group" aria-label="匹配单据">
            {model.cards.map(card => <button type="button" key={String(card.key)}
              className={css.match} aria-pressed={String(card.key) === String(selected?.key)}
              onClick={() => { setSelectedKey(String(card.key)) }}>{card.heading}</button>)}
          </div>}
        </header>
        {notice !== '' && <p className={css.notice} role="status">{notice}</p>}
        {state === 'loading' && <p className={css.message} role="status">正在读取单据详情…</p>}
        {state === 'denied' && <p className={css.message} role="alert">当前账号没有查看该单据的权限。</p>}
        {state === 'failure' && <p className={css.message} role="alert">单据详情读取失败。
          <button type="button" className={css.linkButton} onClick={reload}>重试</button></p>}
        {state === 'ready' && selected === undefined && <p className={css.message}>未找到对应单据，可能已删除或不在当前账号权限范围内。</p>}
        {state === 'ready' && selected !== undefined && <>
          {statusActions.length > 0 && selectedRecordId !== undefined && schema?.statusField !== undefined
            && <section className={css.flow} aria-label="状态流转">
              <span>下一步</span>
              <div className={css.flowActions}>{statusActions.map(action => <button type="button"
                key={action.value} className={css.flowButton} disabled={statusBusy}
                onClick={() => {
                  setNotice('')
                  setStatusError('')
                  setStatusTarget({
                    recordId: selectedRecordId, heading: selected.heading, value: action.value, label: action.label,
                  })
                }}>{`流转为${action.label}`}</button>)}</div>
            </section>}
          {selected.fields.length > 0
            ? <dl className={css.fields}>{selected.fields.map(field => <div key={field.label}>
              <dt>{field.label}</dt><dd>{field.value}</dd>
            </div>)}</dl>
            : <p className={css.message}>当前记录暂无更多可展示字段。</p>}
          <p className={css.hint}>编辑、状态流转与删除仍以服务端校验为准；完整办理可进入明细台账。</p>
        </>}
        <footer className={css.actions}>
          <Button type="button" size="sm" variant="primary" onClick={openLedger}>
            在明细台账中查看
          </Button>
        </footer>
      </div>
    </WorkbenchModal>
    {editorKey !== undefined && selectedRow !== undefined && <HrRecordForm key={editorKey} resource={resource}
      schema={schema} mode="edit" record={selectedRow} onClose={closeEditor} onSaved={handleSaved} />}
    {statusTarget !== undefined && <WorkbenchModal open title={`流转${title}状态`} closeLabel="关闭"
      onClose={closeStatusAction} maxWidth={420}>
      <div className={formCss.confirm}>
        <p>{`确认将「${statusTarget.heading}」流转为「${statusTarget.label}」吗？提交后以服务端状态流转校验为准。`}</p>
        {statusError !== '' && <p role="alert" className={formCss.error}>{statusError}</p>}
        <div className={formCss.confirmActions}>
          <Button type="button" size="sm" variant="outline" disabled={statusBusy}
            onClick={closeStatusAction}>取消</Button>
          <Button type="button" size="sm" variant="primary" disabled={statusBusy} onClick={runStatusAction}>
            {statusBusy ? '正在提交…' : '确认流转'}
          </Button>
        </div>
      </div>
    </WorkbenchModal>}
  </>
}
