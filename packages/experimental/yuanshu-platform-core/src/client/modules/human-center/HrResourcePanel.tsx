/** 人力单据对象工作区：加载分页记录与筛选，支持新增、编辑、删除、查看详情与对象助手。 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ManagementTabs } from '../../shared/management/ManagementTabs.tsx'
import { WorkbenchModal } from '../../shared/BusinessFormModal.tsx'
import { BusinessReadError } from '../../shared/business-read.ts'
import { HrRecordForm } from './HrRecordForm.tsx'
import { HrRecordHistory } from './HrRecordHistory.tsx'
import { HrResourceOverview } from './HrResourceOverview.tsx'
import { deleteHrRecord, fetchHrRecordPage, updateHrRecord } from './hr-resource-source.ts'
import { hrStatusActions, hrStatusFlow } from './hr-record-form-viewmodel.ts'
import { hrResourceCards } from './hr-resource-viewmodel.ts'
import type { HrLoadState, HrRecordCard, HrRecordPage, HrRecordRow, HrResourceRef, HrResourceSchema } from './hr-resource-model.ts'
import { LIST_PAGE_SIZE, ListPagination } from '../../shared/ListPagination.tsx'
import css from './human-center.module.css'
import formCss from './hr-record-form.module.css'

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

/** 待确认的状态流转目标。 */
interface HrStatusTarget {
  readonly recordId: number | string
  readonly heading: string
  readonly value: string
  readonly label: string
}

/** 员工主档来自组织成员视图，后台未提供单据操作历史（history 返回 500），详情不展示历史区块。 */
const HISTORY_UNSUPPORTED_RESOURCES: ReadonlySet<string> = new Set(['members'])

/** 挂载时按资源读取一页单据；资源切换由父级 key 重新挂载，避免混用旧分页。 */
export function HrResourcePanel({ resources, resource, schema, onResourceChange, intro, onAskAssistant, onOpenView, hideTabs = false, initialKeyword = '' }: {
  readonly resources: readonly HrResourceRef[]
  readonly resource: string
  readonly schema: HrResourceSchema | undefined
  readonly onResourceChange: (resource: string) => void
  readonly intro?: ReactNode
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  /** 在同一业务域内切换到指定办理视图的快捷入口（如员工主档跳转员工档案筛选）。 */
  readonly onOpenView?: (() => void) | undefined
  readonly hideTabs?: boolean | undefined
  readonly initialKeyword?: string | undefined
}) {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [keyword, setKeyword] = useState(initialKeyword)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<HrRecordPage>()
  const [state, setState] = useState<HrLoadState>('loading')
  const [selectedKey, setSelectedKey] = useState('')
  const [question, setQuestion] = useState('')
  const [editor, setEditor] = useState<{ readonly key: string; readonly mode: 'create' | 'edit'; readonly record?: HrRecordRow }>()
  const [deleteTarget, setDeleteTarget] = useState<{ readonly card: HrRecordCard; readonly row: HrRecordRow }>()
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [statusTarget, setStatusTarget] = useState<HrStatusTarget>()
  const [statusError, setStatusError] = useState('')
  const [statusBusy, setStatusBusy] = useState(false)
  const [stageCounts, setStageCounts] = useState<readonly { readonly status: string; readonly count: number }[]>([])
  const [notice, setNotice] = useState<{ readonly text: string; readonly error: boolean }>()
  const selectedLabel = resources.find(item => item.id === resource)?.label ?? schema?.title ?? '单据'
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    fetchHrRecordPage(resource, { page, pageSize: LIST_PAGE_SIZE, status, keyword }, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) { setResult(value); setState('ready') }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setResult(undefined)
        setState(error instanceof BusinessReadError && (error.status === 401 || error.status === 403) ? 'denied' : 'failure')
      })
    return () => { controller.abort() }
  }, [resource, page, status, keyword, attempt])
  const model = useMemo(() => hrResourceCards(schema, result?.items ?? []), [schema, result])
  const title = schema?.title ?? selectedLabel
  const cards = model.cards
  const selected = cards.find(card => String(card.key) === selectedKey) ?? cards[0]
  const selectedRow = selected === undefined ? undefined
    : result?.items.find((row, index) => recordKey(row, index) === String(selected.key))
  const selectedRecordId = recordIdOf(selectedRow)
  const rowByKey = useMemo(() => new Map((result?.items ?? []).map((row, index) =>
    [recordKey(row, index), row] as const)), [result])
  const statusActions = useMemo(() => schema === undefined || selectedRow === undefined
    || schema.statusField === undefined ? [] : hrStatusActions(schema, selectedRow), [schema, selectedRow])
  const selectedProtected = useMemo(() => schema !== undefined && selectedRow !== undefined
    && hrStatusFlow(schema, selectedRow).protectedState, [schema, selectedRow])
  const total = result?.total
  const pageCount = total === undefined ? undefined : Math.max(1, Math.ceil(total / LIST_PAGE_SIZE))
  const changePage = useCallback((next: number) => { setPage(next); setSelectedKey('') }, [])
  const closeEditor = useCallback(() => { setEditor(undefined) }, [])
  const handleSaved = useCallback((saved: unknown) => {
    const mode = editor?.mode
    const id = savedRecordId(saved)
    setEditor(undefined)
    if (id !== undefined) setSelectedKey(id)
    setNotice({ text: mode === 'create' ? '记录已新增，列表已刷新。' : '记录已保存，列表已刷新。', error: false })
    setAttempt(value => value + 1)
  }, [editor])
  const closeDelete = useCallback(() => {
    if (deleting) return
    setDeleteTarget(undefined)
    setDeleteError('')
  }, [deleting])
  const confirmDelete = useCallback(async () => {
    if (deleteTarget === undefined || deleting) return
    const id = recordIdOf(deleteTarget.row)
    if (id === undefined) { setDeleteError('当前记录缺少有效标识，无法删除。'); return }
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteHrRecord(resource, id, AbortSignal.timeout(30_000))
      setDeleteTarget(undefined)
      setSelectedKey('')
      setNotice({ text: '记录已删除，列表已刷新。', error: false })
      setAttempt(value => value + 1)
    } catch (failure) {
      setDeleteError(failure instanceof Error && failure.message.trim() !== '' ? failure.message : '删除失败，请稍后重试。')
    } finally {
      setDeleting(false)
    }
  }, [deleteTarget, deleting, resource])
  const runDelete = useCallback(() => { void confirmDelete() }, [confirmDelete])
  const closeStatusAction = useCallback(() => {
    if (!statusBusy) setStatusTarget(undefined)
  }, [statusBusy])
  const confirmStatusAction = useCallback(async () => {
    if (statusTarget === undefined || statusBusy || schema?.statusField === undefined) return
    setStatusBusy(true)
    setStatusError('')
    try {
      await updateHrRecord(resource, statusTarget.recordId, { [schema.statusField]: statusTarget.value },
        AbortSignal.timeout(30_000))
      setStatusTarget(undefined)
      setSelectedKey(String(statusTarget.recordId))
      setNotice({ text: `状态已更新为「${statusTarget.label}」，列表已刷新。`, error: false })
      setAttempt(value => value + 1)
    } catch (failure) {
      setStatusError(failure instanceof Error && failure.message.trim() !== ''
        ? failure.message : '状态流转失败，请检查后重试。')
    } finally {
      setStatusBusy(false)
    }
  }, [statusTarget, statusBusy, schema, resource])
  const runStatusAction = useCallback(() => { void confirmStatusAction() }, [confirmStatusAction])
  const ask = (card: HrRecordCard, prompt: string): void => {
    const context = `当前对象：${title} · ${card.heading}${card.statusLabel === undefined ? '' : `（${card.statusLabel}）`}；`
      + (card.fields.length > 0 ? `字段：${card.fields.map(field => `${field.label}=${field.value}`).join('；')}。` : '暂无更多字段。')
    onAskAssistant?.(`请基于以下人力单据对象回答问题或生成核对摘要。\n${context}\n\n问题：${prompt}`)
  }
  return <>
    {intro}
    {!hideTabs && resources.length > 1 && <ManagementTabs label="人力单据类型" value={resource} variant="segmented"
      onChange={onResourceChange} items={resources.map(item => ({ id: item.id, label: item.label }))} />}
    <div className={css.hrResourceWorkbench}>
      <section className={css.hrResourceList} aria-label={title}>
        <header className={css.hrResourceHeader}>
          <div><h2>{title}</h2><span>{total === undefined ? '正在读取记录' : `共 ${total} 条`}</span></div>
          <div className={css.hrResourceHeaderActions}>
            {resource === 'members' && onOpenView !== undefined && <button type="button" className={css.hrAuxButton}
              onClick={onOpenView}>按状态与部门筛选人员</button>}
            <button type="button" className={css.hrPrimaryLink} disabled={schema === undefined || state !== 'ready'}
              onClick={() => { setEditor({ key: `create-${String(Date.now())}`, mode: 'create' }); setNotice(undefined) }}>
              新增记录
            </button>
          </div>
          {schema?.description !== undefined && schema.description !== '' && <small>{schema.description}</small>}
        </header>
        <HrResourceOverview resource={resource} schema={schema} onStages={setStageCounts} />
        {model.statusOptions.length > 0 && <div className={css.hrStatusChips} role="group" aria-label="状态快捷筛选">
          {model.statusOptions.map((option) => {
            const count = option.value === '' ? undefined
              : stageCounts.find(stage => stage.status === option.value)?.count
            return <button type="button" key={option.value} className={css.hrFilterChip}
              aria-pressed={status === option.value}
              onClick={() => { setStatus(option.value); setPage(1); setSelectedKey('') }}>
              {option.label}{count === undefined ? '' : ` ${String(count)}`}
            </button>
          })}
        </div>}
        <form className={css.hrResourceFilters} onSubmit={(event) => {
          event.preventDefault()
          const input = new FormData(event.currentTarget).get('keyword')
          setKeyword(typeof input === 'string' ? input.trim() : '')
          setPage(1)
          setSelectedKey('')
        }}>
          <label>关键字<input key={keyword} name="keyword" defaultValue={keyword} maxLength={100} placeholder="编号、名称、编码或月份" /></label>
          <button type="submit" className={css.hrPrimaryLink}>查询</button>
          {total !== undefined && <span className={css.hrResourceCount}>共 {total} 条</span>}
        </form>
        {notice !== undefined && <p className={notice.error ? css.alert : css.hrNotice} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
        {state === 'denied' && <p className={css.alert} role="alert">当前账号没有该单据的查询权限。</p>}
        {state === 'failure' && <p className={css.alert} role="alert">单据读取失败。
          <button type="button" className={css.hrPrimaryLink} onClick={() => { setAttempt(value => value + 1) }}>重试</button></p>}
        {state === 'loading' && <p className={css.hrNotice} role="status">正在加载单据…</p>}
        {state === 'ready' && cards.length === 0 && <p className={css.hrNotice} role="status">暂无符合条件的记录。</p>}
        {cards.length > 0 && <div className={css.hrResourceRows} aria-busy={state === 'loading'}>
          {cards.map((card) => {
            const row = rowByKey.get(String(card.key))
            return <div key={card.key} className={css.hrResourceRowWrap}>
              <button type="button" className={css.hrResourceRow}
                aria-current={selected?.key === card.key ? 'true' : undefined}
                onClick={() => { setSelectedKey(String(card.key)); setQuestion('') }}>
                <span className={css.hrResourceRowMain}>
                  <span className={css.hrResourceRowTitle}>{card.heading}
                    {card.statusLabel !== undefined && <span className={css.hrTag} data-tone="accent">{card.statusLabel}</span>}
                  </span>
                  {card.listFields.length > 0 && <span className={css.hrResourceRowMeta}
                    title={card.listFields.map(field => `${field.label}：${field.value}`).join(' · ')}>
                    {card.listFields.map(field => `${field.label}：${field.value}`).join(' · ')}
                  </span>}
                </span>
              </button>
              {row !== undefined && schema !== undefined && !hrStatusFlow(schema, row).protectedState
                && <button type="button" className={css.hrRowAction}
                  aria-label="快速编辑" title={`编辑${card.heading}`}
                  onClick={() => {
                    setSelectedKey(String(card.key))
                    setEditor({ key: `edit-${String(card.key)}-${String(Date.now())}`, mode: 'edit', record: row })
                    setNotice(undefined)
                  }}>编辑</button>}
            </div>
          })}
        </div>}
        {pageCount !== undefined && <ListPagination page={Math.min(page, pageCount)} pageCount={pageCount}
          disabled={state === 'loading'} ariaLabel="人力单据分页" onPage={changePage} />}
      </section>
      <aside className={css.hrDetailPanel} aria-label="人力单据详情">
        {selected === undefined ? <p className={css.hrEmpty}>选择左侧记录查看字段与对象助手。</p> : <>
          <header className={css.hrDetailHeader}>
            <div className={css.hrDetailTitleRow}>
              <div className={css.hrDetailTitleGroup}>
                <h2>{selected.heading}</h2>
                {selected.statusLabel !== undefined && <span className={css.hrTag} data-tone="accent">{selected.statusLabel}</span>}
              </div>
              <div className={css.hrDetailActions}>
                {!selectedProtected && <button type="button" className={css.hrPrimaryLink} disabled={schema === undefined || selectedRow === undefined}
                  onClick={() => { if (selectedRow !== undefined) { setEditor({
                    key: `edit-${String(selected.key)}-${String(Date.now())}`, mode: 'edit', record: selectedRow,
                  }); setNotice(undefined) } }}>
                  编辑
                </button>}
                <button type="button" className={`${css.hrAuxButton} ${css.hrDangerButton}`} disabled={selectedRow === undefined}
                  onClick={() => { if (selectedRow !== undefined) { setDeleteTarget({ card: selected, row: selectedRow }); setDeleteError('') } }}>
                  删除
                </button>
              </div>
            </div>
            <p className={css.hrDetailMeta}>{title}{schema?.description !== undefined && schema.description !== '' ? ` · ${schema.description}` : ''}</p>
          </header>
          <div className={css.hrDetailBody}>
            {statusActions.length > 0 && schema?.statusField !== undefined && selectedRecordId !== undefined
              && <section className={css.hrStatusFlow} aria-label="状态流转">
                <span>下一步</span>
                <div className={css.hrStatusActionRow}>{statusActions.map(action => <button type="button"
                  key={action.value} className={css.hrPrimaryLink} onClick={() => {
                    setStatusTarget({ recordId: selectedRecordId, heading: selected.heading, value: action.value, label: action.label })
                    setStatusError('')
                  }}>流转为{action.label}</button>)}</div>
              </section>}
            {selected.fields.length > 0 ? <dl className={css.hrFields}>{selected.fields.map(field =>
              <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
              : <p className={css.hrEmpty}>当前记录暂无更多可展示字段。</p>}
            {schema?.description !== undefined && schema.description !== '' && <p className={css.hrDetailMeta}>字段与状态按当前后台契约与字典展示；完整办理请以对应后台单据流程为准。</p>}
            {(selectedRecordId !== undefined || onAskAssistant !== undefined)
              && <details className={css.hrDetailMore}>
                <summary>更多信息与帮助</summary>
                <div className={css.hrDetailMoreBody}>
                  {selectedRecordId !== undefined && !HISTORY_UNSUPPORTED_RESOURCES.has(resource)
                    && <HrRecordHistory resource={resource} recordId={selectedRecordId} schema={schema} />}
                  <section className={css.hrAssistant} aria-label="人力助手">
                    <header className={css.hrAssistantHead}><strong>人力助手 · 已带入当前记录字段</strong><span>{title}</span></header>
                    <div className={css.hrAssistantPrompts}>
                      {['这项记录的关键信息有哪些？', '生成这项记录的核对摘要'].map(prompt =>
                        <button type="button" key={prompt} className={css.hrAssistantPrompt}
                          disabled={onAskAssistant === undefined} onClick={() => { ask(selected, prompt) }}>{prompt}</button>)}
                    </div>
                    <form className={css.hrAssistantForm} onSubmit={(event) => {
                      event.preventDefault()
                      const value = question.trim()
                      if (value === '' || onAskAssistant === undefined) return
                      ask(selected, value)
                      setQuestion('')
                    }}>
                      <input className={css.hrAssistantInput} aria-label="人力助手提问"
                        placeholder="向人力助手提问，或描述要核对的事项…" value={question}
                        disabled={onAskAssistant === undefined}
                        onChange={(event) => { setQuestion(event.target.value) }} />
                      <button type="submit" className={css.hrAssistantSend}
                        disabled={onAskAssistant === undefined || question.trim() === ''}>发送</button>
                    </form>
                    {onAskAssistant === undefined && <p className={css.hrAssistantDisabled}>当前环境未连接人力助手，可先查看字段。</p>}
                  </section>
                </div>
              </details>}
          </div>
        </>}
      </aside>
    </div>
    {editor !== undefined && <HrRecordForm key={editor.key} resource={resource} schema={schema} mode={editor.mode}
      record={editor.record} onClose={closeEditor} onSaved={handleSaved} />}
    {statusTarget !== undefined && <WorkbenchModal open title={`流转${title}状态`} closeLabel="关闭"
      onClose={closeStatusAction} maxWidth={420}>
      <div className={formCss.confirm}>
        <p>{`确认将「${statusTarget.heading}」流转为「${statusTarget.label}」吗？提交后以服务端状态流转校验为准。`}</p>
        {statusError !== '' && <p role="alert" className={formCss.error}>{statusError}</p>}
        <div className={formCss.confirmActions}>
          <Button type="button" size="sm" variant="outline" disabled={statusBusy} onClick={closeStatusAction}>取消</Button>
          <Button type="button" size="sm" variant="primary" disabled={statusBusy} onClick={runStatusAction}>
            {statusBusy ? '正在提交…' : '确认流转'}
          </Button>
        </div>
      </div>
    </WorkbenchModal>}
    {deleteTarget !== undefined && <WorkbenchModal open title={`删除${title}`} closeLabel="关闭" onClose={closeDelete} maxWidth={420}>
      <div className={formCss.confirm}>
        <p>{`确认删除「${deleteTarget.card.heading}」吗？删除后不可恢复；已生效或存在下游关联的单据可能被后台拒绝。`}</p>
        {deleteError !== '' && <p role="alert" className={formCss.error}>{deleteError}</p>}
        <div className={formCss.confirmActions}>
          <Button type="button" size="sm" variant="outline" disabled={deleting} onClick={closeDelete}>取消</Button>
          <Button type="button" size="sm" variant="primary" disabled={deleting} onClick={runDelete}>
            {deleting ? '正在删除…' : '确认删除'}
          </Button>
        </div>
      </div>
    </WorkbenchModal>}
  </>
}
