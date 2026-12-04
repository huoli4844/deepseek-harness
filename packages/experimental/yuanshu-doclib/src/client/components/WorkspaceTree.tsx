/** 个人资料工作区树：工作区列表与按需展开的目录，不读取业务后台。 */
import { useEffect, useRef, useState } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DoclibT } from '../model.ts'
import type { WorkspaceBrowser } from '../use-workspace.ts'
import { FolderBadge } from './FileBadge.tsx'
import css from '../doclib.module.css'
import treeCss from './DoclibRail.module.css'

type FolderMap = ReadonlyMap<string, readonly string[]>

/** 工作区名称为树根；展开后按需载入子文件夹，选中目录更新右侧列表。 */
export function WorkspaceTree({ browser, t }: { readonly browser: WorkspaceBrowser; readonly t: DoclibT }) {
  const [folders, setFolders] = useState<FolderMap>(() => new Map())
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(['']))
  const [loading, setLoading] = useState<ReadonlySet<string>>(() => new Set())
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set())
  const requests = useRef(new Set<AbortController>())

  useEffect(() => () => { for (const request of requests.current) request.abort() }, [])

  useEffect(() => {
    setFolders(new Map())
    setExpanded(new Set(['']))
    setFailed(new Set())
  }, [browser.workspaceId, browser.root])

  useEffect(() => {
    if (browser.root === undefined) return
    const controller = new AbortController()
    const paths = ['', ...browser.segments.map(item => item.path)]
    setExpanded(previous => new Set([...previous, ...paths]))
    for (const path of paths) {
      setLoading(previous => new Set(previous).add(path))
      void browser.listDirectories(path, controller.signal).then((items) => {
        if (controller.signal.aborted) return
        setFolders(previous => new Map(previous).set(path, items.map(item => item.name)))
        setFailed((previous) => { const next = new Set(previous); next.delete(path); return next })
      }).catch(() => {
        if (!controller.signal.aborted) setFailed(previous => new Set(previous).add(path))
      }).finally(() => {
        if (controller.signal.aborted) return
        setLoading((previous) => { const next = new Set(previous); next.delete(path); return next })
      })
    }
    return () => { controller.abort() }
  }, [browser.root, browser.workspaceId, browser.path, browser.listDirectories])

  const load = (path: string) => {
    const controller = new AbortController()
    requests.current.add(controller)
    setLoading(previous => new Set(previous).add(path))
    setFailed((previous) => { const next = new Set(previous); next.delete(path); return next })
    void browser.listDirectories(path, controller.signal).then((items) => {
      if (controller.signal.aborted) return
      setFolders(previous => new Map(previous).set(path, items.map(item => item.name)))
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(previous => new Set(previous).add(path))
    }).finally(() => {
      requests.current.delete(controller)
      if (!controller.signal.aborted) setLoading((previous) => { const next = new Set(previous); next.delete(path); return next })
    })
  }

  const toggle = (path: string) => {
    if (expanded.has(path)) {
      setExpanded((previous) => { const next = new Set(previous); next.delete(path); return next })
      return
    }
    setExpanded(previous => new Set(previous).add(path))
    if (!folders.has(path)) load(path)
  }

  const nodes = (path: string, depth: number): React.ReactNode => expanded.has(path) && folders.get(path)?.map((name) => {
    const child = path === '' ? name : `${path}/${name}`
    return <li key={child}>
      <div className={treeCss.railTreeRow} style={{ paddingInlineStart: depth * 12 }}>
        <button type="button" className={treeCss.railTreeToggle} aria-expanded={expanded.has(child)}
          aria-label={`${t(expanded.has(child) ? 'doclib.rail.collapse' : 'doclib.rail.expand')} ${name}`}
          onClick={() => { toggle(child) }}>{expanded.has(child) ? '▾' : '▸'}</button>
        <Tooltip label={child} onlyWhenClipped portal><button type="button"
          className={`${css.railListItem} ${treeCss.railTreeRowButton} ${browser.path === child ? css.railListItemActive : ''}`}
          aria-current={browser.path === child ? 'page' : undefined}
          onClick={() => { browser.navigate(child); setExpanded(previous => new Set(previous).add(child)) }}>
          <FolderBadge /><span className={css.railItemText}>{name}</span>
        </button></Tooltip>
      </div>
      {loading.has(child) && expanded.has(child) && <p className={css.railEmpty}>{t('doclib.loading')}</p>}
      {failed.has(child) && <button type="button" className={css.railListItem}
        onClick={() => { load(child) }}>{t('doclib.retry')}</button>}
      {expanded.has(child) && <ul className={css.railList}>{nodes(child, depth + 1)}</ul>}
    </li>
  })

  const options = browser.workspaceOptions.length > 0 ? browser.workspaceOptions : [{
    workspaceId: browser.workspaceId ?? '', title: browser.workspaceTitle ?? t('doclib.rail.workspaceName'),
  }]
  return <ul className={css.railList} aria-label={t('doclib.rail.workspace')}>
    {options.map(option => <li key={option.workspaceId}>
      <button type="button" className={`${css.railListItem} ${option.workspaceId === browser.workspaceId ? css.railListItemActive : ''}`}
        title={option.workspaceId === browser.workspaceId ? browser.root : undefined}
        aria-current={option.workspaceId === browser.workspaceId && browser.path === '' ? 'page' : undefined}
        onClick={() => { if (option.workspaceId !== '') browser.selectWorkspace(option.workspaceId); browser.navigate('') }}>
        <FolderBadge /><span className={css.railItemText}>{option.title
          ?? (option.workspaceId === browser.workspaceId ? browser.workspaceTitle : undefined)
          ?? t('doclib.rail.ungrouped')}</span>
      </button>
      {(option.workspaceId === browser.workspaceId || browser.workspaceOptions.length === 0) && <>
        {loading.has('') && <p className={css.railEmpty}>{t('doclib.loading')}</p>}
        <ul className={css.railList}>{nodes('', 1)}</ul>
      </>}
    </li>)}
  </ul>
}
