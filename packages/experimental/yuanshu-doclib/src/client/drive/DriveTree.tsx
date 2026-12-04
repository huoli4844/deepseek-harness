/** 网盘目录树：只按需读取已展开目录，经资料中心宿主代理获取数据，不接触鉴权细节。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DoclibT } from '../model.ts'
import { FolderBadge } from '../components/FileBadge.tsx'
import { listDrive, type DriveArea, type DriveEntry } from './source.ts'
import css from '../doclib.module.css'
import treeCss from '../components/DoclibRail.module.css'

type FolderMap = ReadonlyMap<number, readonly DriveEntry[]>

/** 读取一个目录的全部分页，仅保留文件夹供树使用。 */
async function foldersIn(area: DriveArea, parent: number, signal: AbortSignal): Promise<readonly DriveEntry[]> {
  const first = await listDrive(area, parent, 1, signal)
  const folders = first.entries.filter(item => item.kind === 'folder')
  for (let page = 2; page <= Math.ceil(first.total / 100); page += 1) {
    const result = await listDrive(area, parent, page, signal)
    if (result.entries.length === 0) throw new Error('incomplete-drive-list')
    folders.push(...result.entries.filter(item => item.kind === 'folder'))
  }
  return folders
}

/** 个人与公共网盘共用的左栏目录树。 */
export function DriveTree({ area, t, selected, path, version, onSelect }: {
  readonly area: DriveArea
  readonly t: DoclibT
  readonly selected: number
  readonly path: readonly DriveEntry[]
  readonly version: number
  readonly onSelect: (id: number) => void
}) {
  const [folders, setFolders] = useState<FolderMap>(() => new Map())
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => new Set([0]))
  const [loading, setLoading] = useState<ReadonlySet<number>>(() => new Set())
  const [failed, setFailed] = useState<ReadonlySet<number>>(() => new Set())
  const controllers = useRef(new Map<number, AbortController>())
  const foldersRef = useRef(folders)
  const expandedRef = useRef(expanded)
  foldersRef.current = folders
  expandedRef.current = expanded

  const load = useCallback((id: number, refresh = false) => {
    if (controllers.current.has(id) || (!refresh && foldersRef.current.has(id))) return
    const controller = new AbortController()
    controllers.current.set(id, controller)
    setLoading(previous => new Set(previous).add(id))
    setFailed((previous) => { const next = new Set(previous); next.delete(id); return next })
    void foldersIn(area, id, controller.signal).then((items) => {
      if (controller.signal.aborted) return
      setFolders(previous => new Map(previous).set(id, items))
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(previous => new Set(previous).add(id))
    }).finally(() => {
      if (controllers.current.get(id) !== controller) return
      controllers.current.delete(id)
      setLoading((previous) => { const next = new Set(previous); next.delete(id); return next })
    })
  }, [area])

  useEffect(() => {
    for (const id of expandedRef.current) load(id, true)
    return () => { for (const controller of controllers.current.values()) controller.abort(); controllers.current.clear() }
  }, [load, version])

  useEffect(() => {
    if (path.length === 0) return
    setExpanded(previous => new Set([...previous, 0, ...path.map(item => item.id)]))
  }, [path])

  const toggle = (id: number) => {
    if (expanded.has(id)) {
      setExpanded((previous) => { const next = new Set(previous); next.delete(id); return next })
    } else {
      setExpanded(previous => new Set(previous).add(id))
      load(id)
    }
  }

  const rows = (id: number, depth: number): React.ReactNode => {
    if (!expanded.has(id)) return null
    return folders.get(id)?.map(item => <li key={item.id}>
      <div className={treeCss.railTreeRow} style={{ paddingInlineStart: 4 + depth * 12 }}>
        <button type="button" className={treeCss.railTreeToggle}
          title={t(expanded.has(item.id) ? 'doclib.rail.collapse' : 'doclib.rail.expand')}
          aria-label={`${t(expanded.has(item.id) ? 'doclib.rail.collapse' : 'doclib.rail.expand')} ${item.name}`}
          aria-expanded={expanded.has(item.id)} onClick={() => { toggle(item.id) }}>
          {expanded.has(item.id) ? '▾' : '▸'}
        </button>
        <Tooltip label={item.name} onlyWhenClipped portal>
          <button type="button" className={item.id === selected
            ? `${css.railListItem} ${treeCss.railTreeRowButton} ${css.railListItemActive}`
            : `${css.railListItem} ${treeCss.railTreeRowButton}`}
          aria-current={item.id === selected ? 'page' : undefined}
          onClick={() => { onSelect(item.id); setExpanded(previous => new Set(previous).add(item.id)); load(item.id) }}>
            <FolderBadge /><span className={css.railItemText}>{item.name}</span>
          </button>
        </Tooltip>
      </div>
      {loading.has(item.id) && expanded.has(item.id) && <p className={css.railEmpty}>{t('doclib.loading')}</p>}
      {failed.has(item.id) && expanded.has(item.id) && <button type="button" className={css.railListItem}
        onClick={() => { load(item.id, true) }}>{t('doclib.retry')}</button>}
      {expanded.has(item.id) && <ul className={css.railList}>{rows(item.id, depth + 1)}</ul>}
    </li>)
  }

  return <>
    <div className={css.railSectionHead}>{t('doclib.rail.directories')}</div>
    <ul className={css.railList} aria-label={t('doclib.drive.path')}>
      <li><button type="button" className={selected === 0 ? `${css.railListItem} ${css.railListItemActive}` : css.railListItem}
        aria-current={selected === 0 ? 'page' : undefined} onClick={() => { onSelect(0) }}>
        <span className={css.railItemText}>{t(`doclib.tab.drive-${area}`)}</span>
      </button></li>
      {rows(0, 0)}
    </ul>
    {loading.has(0) && <p className={css.railEmpty}>{t('doclib.loading')}</p>}
    {failed.has(0) && <button type="button" className={css.railListItem} onClick={() => { load(0, true) }}>{t('doclib.retry')}</button>}
  </>
}
