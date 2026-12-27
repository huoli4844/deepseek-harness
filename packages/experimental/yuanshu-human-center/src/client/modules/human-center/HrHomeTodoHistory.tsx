/** 首页历史积压待办：列出超期超过 90 天的记录，支持勾选并按后台终态批量归档。 */
import { useCallback, useMemo, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrTodoArchiveEntry, HrTodoArchiveResult } from './home-todos-archive.ts'
import { HR_HOME_TODO_PREVIEW_ROWS, hrHomeTodoFilteredRows } from './home-todos-filter.ts'
import { HR_HOME_TODO_HISTORY_DAYS } from './home-todos-urgency.ts'
import type { HrHomeTodoGroup, HrHomeTodoItem } from './home-todos-viewmodel.ts'
import type { HrTabId } from './hr-resource-model.ts'
import css from './human-ops-overview.module.css'
import wbCss from './human-workbench.module.css'
import layout from './human-workbench-layout.module.css'
import formCss from './hr-record-form.module.css'

function rowKey(group: HrHomeTodoGroup, item: HrHomeTodoItem): string {
  return `${group.id}:${item.key}`
}

/**
 * 渲染历史积压待办表格与批量归档确认。
 * @param props - 历史积压分组、展开状态、查看回调与批量归档回调。
 * @returns 历史积压面板。
 */
export function HrHomeTodoHistory({ groups, expanded, onToggleExpand, onOpen, onOpenRecord, onBatchArchive, onNotice }: {
  readonly groups: readonly HrHomeTodoGroup[]
  readonly expanded: boolean
  readonly onToggleExpand: () => void
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenRecord?: ((resource: string, keyword?: string, recordId?: number | string) => void) | undefined
  /** 提交批量归档；返回成功数与失败明细，成功后由调用方刷新待办。 */
  readonly onBatchArchive?: ((entries: readonly HrTodoArchiveEntry[]) => Promise<HrTodoArchiveResult>) | undefined
  /** 归档成功后上报回执文案，由父级保留以跨过待办重新读取。 */
  readonly onNotice?: ((notice: string) => void) | undefined
}) {
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  const rows = useMemo(() => hrHomeTodoFilteredRows(groups, 'all', expanded), [groups, expanded])
  // 全选与归档计数覆盖全部历史积压，不受折叠时仅展示前几行的影响。
  const archivableRows = useMemo(
    () => hrHomeTodoFilteredRows(groups, 'all', true)
      .filter(row => row.item.archiveTarget !== undefined && row.item.recordId !== undefined),
    [groups],
  )
  const selectedRows = useMemo(
    () => archivableRows.filter(row => selectedKeys.has(rowKey(row.group, row.item))),
    [archivableRows, selectedKeys],
  )
  const allSelected = archivableRows.length > 0 && selectedRows.length === archivableRows.length
  const entries = useMemo<readonly HrTodoArchiveEntry[]>(() => selectedRows.flatMap(({ group, item }) => {
    const target = item.archiveTarget
    if (target === undefined || item.recordId === undefined) return []
    return [{
      key: rowKey(group, item), title: item.title, resource: group.target.resource,
      recordId: item.recordId, ...target,
    }]
  }), [selectedRows])
  const toggleRow = (key: string): void => {
    setSelectedKeys((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  const toggleAll = (): void => {
    setSelectedKeys(allSelected ? new Set() : new Set(archivableRows.map(row => rowKey(row.group, row.item))))
  }
  const archiveAll = (): void => {
    if (busy || archivableRows.length === 0) return
    setError('')
    onNotice?.('')
    setSelectedKeys(new Set(archivableRows.map(row => rowKey(row.group, row.item))))
    setConfirming(true)
  }
  const closeConfirm = useCallback((): void => {
    if (busy) return
    setConfirming(false)
    setError('')
  }, [busy])
  const submitArchive = useCallback(async (): Promise<void> => {
    if (busy || onBatchArchive === undefined || entries.length === 0) return
    setBusy(true)
    setError('')
    try {
      const result = await onBatchArchive(entries)
      setConfirming(false)
      setSelectedKeys(new Set())
      const failedNote = result.failed.length === 0 ? ''
        : `；${String(result.failed.length)} 项失败：${result.failed.slice(0, 2).map(item => `${item.title}（${item.message}）`).join('、')}`
      onNotice?.(`已归档 ${String(result.succeeded)} 项${failedNote}。`)
    } catch (caught) {
      setError(caught instanceof Error && caught.message.trim() !== '' ? caught.message : '批量归档失败，请稍后重试。')
    } finally {
      setBusy(false)
    }
  }, [busy, entries, onBatchArchive, onNotice])
  const confirmArchive = useCallback((): void => { void submitArchive() }, [submitArchive])
  const canBulk = onBatchArchive !== undefined && archivableRows.length > 0
  return <div className={layout.tabPanel} role="tabpanel" aria-label="历史积压">
    <p className={layout.tabScope}>
      {`超期超过 ${String(HR_HOME_TODO_HISTORY_DAYS)} 天的历史积压 · 共 ${String(total)} 项 · 核对后批量归档，或进入台账逐条处理`}
    </p>
    {total === 0 ? <p className={css.todoMessage}>当前没有历史积压事项。</p> : <>
      {canBulk && <div className={wbCss.archiveBar} role="group" aria-label="历史积压批量归档">
        <label className={wbCss.archiveCheck}>
          <input type="checkbox" checked={allSelected} onChange={toggleAll} />全选可归档（{String(archivableRows.length)}）
        </label>
        <button type="button" className={wbCss.todoPrimaryAction}
          disabled={selectedRows.length === 0 || busy}
          onClick={() => { setError(''); onNotice?.(''); setConfirming(true) }}>
          {`批量归档所选（${String(selectedRows.length)}）`}
        </button>
        <button type="button" className={css.todoAction} disabled={busy} onClick={archiveAll}>
          {`归档全部可归档（${String(archivableRows.length)}）`}
        </button>
      </div>}
      <div className={css.todoTableWrap}>
        <table className={`${css.todoTable} ${layout.actionTable}`}>
          <thead><tr><th>归档</th><th>类型</th><th>对象</th><th>事项</th><th>操作</th></tr></thead>
          <tbody>{rows.map(({ group, item }) => {
            const key = rowKey(group, item)
            const target = item.archiveTarget
            const checked = selectedKeys.has(key)
            return <tr key={`${group.id}-${item.key}`}>
              <td>{target !== undefined && item.recordId !== undefined
                ? <input type="checkbox" aria-label={`选择归档 ${item.title}`} checked={checked}
                  disabled={busy} onChange={() => { toggleRow(key) }} />
                : <span className={wbCss.archiveHint}>需逐条核对</span>}</td>
              <td><span className={css.todoType} data-tone={group.tone}>{group.title}</span></td>
              <td className={css.todoObject}>{item.title}</td>
              <td className={css.todoDetail}>{item.detail}
                {target !== undefined && <span className={wbCss.archiveHint}>{`归档为${target.label}`}</span>}</td>
              <td><div className={wbCss.todoActions}>
                <button type="button" className={css.todoAction}
                  disabled={onOpen === undefined && onOpenRecord === undefined}
                  onClick={() => {
                    if (onOpenRecord !== undefined && item.keyword !== '') {
                      onOpenRecord(group.target.resource, item.keyword, item.recordId)
                    }
                    else onOpen?.(group.target.tab, group.target.resource)
                  }}>{group.target.actionLabel}</button>
              </div></td>
            </tr>
          })}</tbody>
        </table>
      </div>
      {total > HR_HOME_TODO_PREVIEW_ROWS && <button type="button" className={css.todoExpand}
        onClick={onToggleExpand}>{expanded ? '收起历史积压' : `展开全部历史积压 ${String(total)} 项`}</button>}
    </>}
    {confirming && <WorkbenchModal open title="批量归档历史积压" closeLabel="关闭" onClose={closeConfirm} maxWidth={460}>
      <div className={formCss.confirm}>
        <p>{`确认将所选 ${String(entries.length)} 项历史积压单据写入归档终态吗？归档后将不再出现在有效待办中，操作以服务端校验为准。`}</p>
        <ul className={wbCss.archiveList}>
          {entries.slice(0, 6).map(entry => <li key={entry.key}>{`${entry.title} -> ${entry.label}`}</li>)}
          {entries.length > 6 && <li>{`… 另有 ${String(entries.length - 6)} 项`}</li>}
        </ul>
        {error !== '' && <p role="alert" className={formCss.error}>{error}</p>}
        <div className={formCss.confirmActions}>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={closeConfirm}>取消</Button>
          <Button type="button" size="sm" variant="primary" disabled={busy} onClick={confirmArchive}>
            {busy ? '正在归档…' : '确认归档'}
          </Button>
        </div>
      </div>
    </WorkbenchModal>}
  </div>
}
