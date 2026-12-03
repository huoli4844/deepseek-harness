/** 网盘容器：目录分页、上传和下载由当前员工授权代理执行；不轮询目录。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FileActions } from '@deepseek-ai/dsh-client-ui-file-actions/types'
import type { DoclibT } from '../model.ts'
import { downloadWorkspaceEntry } from '../file-actions.ts'
import { attachFilesToConversation } from '../attach-to-conversation.ts'
import { ColumnResizer, useColumnWidths } from '../components/ColumnResizer.tsx'
import { downloadDrive, listDrive, uploadDrive, type DriveArea, type DriveEntry } from './source.ts'
import { drivePageNumbers, sortDriveEntries, type DriveSort, type DriveSortField } from './viewmodel.ts'
import css from './drive.module.css'

/** 个人或公共网盘内容。 */
export function DrivePanel({ area, t, fileActions, onPreview }: {
  readonly area: DriveArea
  readonly t: DoclibT
  readonly fileActions?: FileActions | undefined
  readonly onPreview: (item: DriveEntry, area: DriveArea) => void
}) {
  const [parent, setParent] = useState(0)
  const [path, setPath] = useState<readonly DriveEntry[]>([])
  const [entries, setEntries] = useState<readonly DriveEntry[]>([])
  const [page, setPage] = useState(1)
  const [jump, setJump] = useState('1')
  const [sort, setSort] = useState<DriveSort>({ field: 'name', direction: 'asc' })
  const columns = useColumnWidths<DriveSortField>()
  const [total, setTotal] = useState<number | undefined>()
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState('')
  const [version, setVersion] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const reload = useCallback(() => { setVersion(value => value + 1) }, [])

  useEffect(() => {
    if (area !== 'personal') return
    window.addEventListener('yuanshu-drive-updated', reload)
    return () => { window.removeEventListener('yuanshu-drive-updated', reload) }
  }, [area, reload])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(false)
    void (async () => {
      const first = await listDrive(area, parent, 1, controller.signal)
      const collected = [...first.entries]
      for (let nextPage = 2; nextPage <= Math.ceil(first.total / 100); nextPage += 1) {
        const result = await listDrive(area, parent, nextPage, controller.signal)
        if (result.entries.length === 0) throw new Error('incomplete-drive-list')
        collected.push(...result.entries)
      }
      if (collected.length < first.total) throw new Error('incomplete-drive-list')
      if (controller.signal.aborted) return
      setEntries(collected)
      setPath(first.path)
      setTotal(first.total)
    })().catch(() => {
      if (!controller.signal.aborted) setError(true)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => { controller.abort() }
  }, [area, parent, version])

  const open = (id: number) => { setParent(id); setPage(1); setJump('1') }
  const changePage = (next: number) => { setPage(next); setJump(String(next)) }
  const pages = Math.max(1, Math.ceil((total ?? 0) / 100))
  const shown = sortDriveEntries(entries, sort).slice((page - 1) * 100, page * 100)
  const changeSort = (field: DriveSortField) => {
    setSort(previous => ({ field, direction: previous.field === field && previous.direction === 'asc' ? 'desc' : 'asc' }))
    changePage(1)
  }
  const header = (field: DriveSortField, label: string) => <th scope="col"
    style={columns.widths[field] === undefined ? undefined : { width: columns.widths[field] }}
    aria-sort={sort.field === field ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" onClick={() => { changeSort(field) }}>
      {label}{sort.field === field ? (sort.direction === 'asc' ? ' ↑' : ' ↓') : ''}
    </button>
    <ColumnResizer label={t('doclib.column.resize')} onResize={(width) => { columns.resize(field, width) }} />
  </th>
  const save = async (item: DriveEntry) => {
    setBusy(true)
    const outcome = await downloadWorkspaceEntry(fileActions, item.name,
      signal => downloadDrive(area, item.id, signal))
    if (outcome !== 'cancelled') setNotice(t(outcome === 'failed' ? 'doclib.drive.downloadFailed' : 'doclib.drive.downloaded'))
    setBusy(false)
  }
  const attach = async (item: DriveEntry) => {
    setBusy(true)
    try {
      const blob = await downloadDrive(area, item.id, AbortSignal.timeout(60_000))
      const outcome = attachFilesToConversation([new File([blob], item.name, { type: blob.type })])
      setNotice(t(outcome === 'attached' ? 'doclib.menu.attached' : 'doclib.menu.attachFailed'))
    } catch {
      setNotice(t('doclib.menu.attachFailed'))
    } finally { setBusy(false) }
  }
  const upload = async (files: FileList | null) => {
    if (files === null || files.length === 0) return
    setBusy(true)
    let completed = 0
    try {
      for (const file of Array.from(files)) {
        await uploadDrive(area, parent, file, AbortSignal.timeout(10 * 60_000))
        completed += 1
      }
      setNotice(t('doclib.drive.uploaded', { count: completed }))
      reload()
    } catch {
      setNotice(t('doclib.drive.uploadFailed', { count: completed }))
    } finally { setBusy(false) }
  }
  return <div className={css.panel}>
    <div className={css.toolbar}>
      <div className={css.crumb} aria-label={t('doclib.drive.path')}>
        <button type="button" onClick={() => { open(0) }}>{t(`doclib.tab.drive-${area}`)}</button>
        {path.map(folder => <button type="button" key={folder.id} onClick={() => { open(folder.id) }}> / {folder.name}</button>)}
      </div>
      <button type="button" onClick={() => { reload() }} disabled={busy}>{t('doclib.rail.refresh')}</button>
      <button type="button" onClick={() => { input.current?.click() }} disabled={busy}>{t('doclib.files.upload')}</button>
      <input ref={input} type="file" multiple hidden onChange={(event) => {
        void upload(event.target.files)
        event.target.value = ''
      }} />
    </div>
    {notice !== '' && <p role="status" className={css.notice}>{notice}</p>}
    {error ? <p className={css.message}>{t('doclib.drive.error')} <button type="button" onClick={() => { reload() }}>{t('doclib.retry')}</button></p>
      : loading ? <p className={css.message}>{t('doclib.loading')}</p>
        : <div className={css.scroll}><table className={css.table}>
          <thead><tr>{header('name', t('doclib.column.name'))}{header('kind', t('doclib.column.kind'))}
            {header('size', t('doclib.column.size'))}{header('updatedAt', t('doclib.column.updatedAt'))}
            <th scope="col">{t('doclib.drive.actions')}</th></tr></thead>
          <tbody>{shown.map(item => <tr key={item.id}>
            <td title={item.name}>{item.kind === 'folder'
              ? <button type="button" onClick={() => { open(item.id) }}>📁 {item.name}</button> : item.name}</td>
            <td>{t(item.kind === 'folder' ? 'doclib.fileKind.directory' : 'doclib.fileKind.file')}</td>
            <td>{item.kind === 'file' ? item.size.toLocaleString() : '—'}</td>
            <td>{item.updatedAt ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.updatedAt)) : '—'}</td>
            <td>{item.kind === 'file' && <><button type="button" onClick={() => { onPreview(item, area) }}>{t('doclib.menu.preview')}</button>
              <button type="button" disabled={busy} onClick={() => { void save(item) }}>{t('doclib.menu.download')}</button>
              <button type="button" disabled={busy} onClick={() => { void attach(item) }}>{t('doclib.menu.attachToChat')}</button></>}</td>
          </tr>)}</tbody>
        </table>{entries.length === 0 && <p className={css.message}>{t('doclib.empty')}</p>}</div>}
    <nav className={css.pagination} aria-label={t('doclib.pagination')}>
      <span>{t('doclib.drive.total', { total: total ?? '—' })}</span>
      <button type="button" disabled={page <= 1 || loading} onClick={() => { changePage(page - 1) }}>{t('doclib.previousPage')}</button>
      {drivePageNumbers(page, pages).map(number => <button type="button" key={number}
        aria-current={number === page ? 'page' : undefined} disabled={loading}
        onClick={() => { changePage(number) }}>{number}</button>)}
      <input className={css.jump} type="number" min={1} max={pages} value={jump}
        aria-label={t('doclib.drive.jump')} onChange={(event) => { setJump(event.target.value) }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          const next = Number(jump)
          if (Number.isInteger(next) && next >= 1 && next <= pages) changePage(next)
        }} />
      <button type="button" disabled={loading || page >= pages} onClick={() => { changePage(page + 1) }}>{t('doclib.nextPage')}</button>
    </nav>
  </div>
}
