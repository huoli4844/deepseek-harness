/** 网盘容器：目录分页、上传和下载由当前员工授权代理执行；不轮询目录。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { FileActions } from '@deepseek-ai/dsh-client-ui-file-actions/types'
import type { DoclibT } from '../model.ts'
import { downloadWorkspaceEntry } from '../file-actions.ts'
import { attachFilesToConversation } from '../attach-to-conversation.ts'
import { FileContextMenu, type ContextMenuState } from '../components/FileContextMenu.tsx'
import { kindByName, type DoclibMimeKind } from '../viewmodel.ts'
import { downloadDrive, listDrive, uploadDrive, type DriveArea, type DriveEntry } from './source.ts'
import { drivePageNumbers, sortDriveEntries, type DriveSort, type DriveSortField } from './viewmodel.ts'
import { DriveTree } from './DriveTree.tsx'
import { DriveTable } from './DriveTable.tsx'
import docCss from '../doclib.module.css'
import css from './drive.module.css'

/** 个人或公共网盘内容。 */
export function DrivePanel({ area, t, treeHost, fileActions, onPreview }: {
  readonly area: DriveArea
  readonly t: DoclibT
  readonly treeHost?: HTMLDivElement | null
  readonly fileActions?: FileActions | undefined
  readonly onPreview: (item: DriveEntry, area: DriveArea) => void
}) {
  const [parent, setParent] = useState(0)
  const [path, setPath] = useState<readonly DriveEntry[]>([])
  const [entries, setEntries] = useState<readonly DriveEntry[]>([])
  const [page, setPage] = useState(1)
  const [jump, setJump] = useState('1')
  const [sort, setSort] = useState<DriveSort>({ field: 'name', direction: 'asc' })
  const [menu, setMenu] = useState<ContextMenuState>()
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
  const kinds = new Map<DoclibMimeKind | 'folder', number>()
  for (const item of shown) {
    const kind = item.kind === 'folder' ? 'folder' : kindByName(item.name)
    kinds.set(kind, (kinds.get(kind) ?? 0) + 1)
  }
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
    {treeHost && createPortal(<DriveTree area={area} t={t} selected={parent}
      path={path} version={version} onSelect={open} />, treeHost)}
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
    <div className={docCss.stats} aria-label={t('doclib.stat.label')}>
      <div className={docCss.statCard}><span className={docCss.statLabel}>{t('doclib.stat.total')}</span>
        <strong className={docCss.statValue}>{total ?? '—'}</strong></div>
      {[...kinds].map(([kind, count]) => <div className={docCss.statCard} key={kind}>
        <span className={docCss.statLabel}>{kind === 'folder' ? t('doclib.fileKind.directory')
          : t(`doclib.stat.kind.${kind}`)}</span>
        <strong className={docCss.statValue}>{count}</strong>
      </div>)}
    </div>
    {notice !== '' && <p role="status" className={css.notice}>{notice}</p>}
    {error ? <p className={css.message}>{t('doclib.drive.error')} <button type="button" onClick={() => { reload() }}>{t('doclib.retry')}</button></p>
      : loading ? <p className={css.message}>{t('doclib.loading')}</p>
        : <DriveTable entries={shown} sort={sort} t={t} onSort={changeSort}
          onOpen={(item) => { if (item.kind === 'folder') open(item.id); else onPreview(item, area) }}
          onMenu={(event, item) => { setMenu({ x: event.clientX, y: event.clientY, items: item.kind === 'folder'
            ? [{ id: 'open', label: t('doclib.files.openFolder'), run: () => { open(item.id) } }]
            : [
              { id: 'preview', label: t('doclib.menu.preview'), run: () => { onPreview(item, area) } },
              { id: 'download', label: t('doclib.menu.download'), run: () => { void save(item) }, disabled: busy },
              { id: 'attach', label: t('doclib.menu.attachToChat'), run: () => { void attach(item) }, disabled: busy },
            ] }) }} />}
    {menu && <FileContextMenu menu={menu} onClose={() => { setMenu(undefined) }} />}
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
