/** 文件同步编排：启动及工作区切换时核对一次，此后仅响应目录变化；不依赖页面展示。 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { currentWorkspace, type SessionsService, type WorkspaceFilesRemote, type WorkspacesService } from '../workspace-source.ts'
import { syncWorkspaceOutputs } from './sync.ts'
import { watchOutputDirectory } from './watch.ts'

/** 当前同步状态。 */
export type OutputSyncState = 'idle' | 'syncing' | 'ready' | 'error'
let latestState: OutputSyncState = 'idle'

function publish(state: OutputSyncState): void {
  latestState = state
  window.dispatchEvent(new Event('yuanshu-drive-sync-state'))
}

/** 资料中心读取常驻同步任务的当前状态。 */
export function useDriveSyncStatus(): OutputSyncState {
  const [state, setState] = useState(latestState)
  useEffect(() => {
    const listener = () => { setState(latestState) }
    window.addEventListener('yuanshu-drive-sync-state', listener)
    return () => { window.removeEventListener('yuanshu-drive-sync-state', listener) }
  }, [])
  return state
}

/** 目录变化后去抖同步；联网恢复或重新聚焦时补偿断开的监听。 */
export function useOutputSync(remote: WorkspaceFilesRemote, root?: string, sessionId?: string, title?: string): OutputSyncState {
  const [state, setState] = useState<OutputSyncState>('idle')
  useEffect(() => {
    if (!root || !sessionId) return
    const controller = new AbortController()
    let running = false
    let pending = false
    let debounce: ReturnType<typeof setTimeout> | undefined
    const watching = new Set<string>()
    const failedWatches = new Set<string>()
    const syncedVersions = new Map<string, string>()
    let accountKey = ''
    let syncFailed = false
    const changed = () => {
      if (controller.signal.aborted) return
      if (debounce !== undefined) clearTimeout(debounce)
      debounce = setTimeout(() => { void run() }, 700)
    }
    const watch = (path: string) => {
      if (watching.has(path)) return
      watching.add(path)
      failedWatches.delete(path)
      watchOutputDirectory(remote, sessionId, path, controller.signal, changed, (error) => {
        watching.delete(path)
        failedWatches.add(path)
        console.error('[yuanshu-doclib] 工作区目录监听失败', path, error)
      })
    }
    const run = async () => {
      if (running) { pending = true; return }
      const token = localStorage.getItem('workbench-client-token')
      if (!token) return
      const currentAccount = `${token}\n${localStorage.getItem('yuanshu-active-tenant') ?? ''}`
      if (accountKey !== currentAccount) { syncedVersions.clear(); accountKey = currentAccount }
      running = true
      setState('syncing')
      publish('syncing')
      try {
        const count = await syncWorkspaceOutputs(remote, { root, sessionId, title }, controller.signal, watch, syncedVersions)
        if (count > 0) window.dispatchEvent(new Event('yuanshu-drive-updated'))
        syncFailed = false
        if (!controller.signal.aborted) { setState('ready'); publish('ready') }
      } catch (error) {
        if (!controller.signal.aborted) {
          syncFailed = true
          console.error('[yuanshu-doclib] 工作区文件同步失败', error)
          setState('error')
          publish('error')
        }
      } finally {
        running = false
        if (pending && !controller.signal.aborted) { pending = false; changed() }
      }
    }
    void run()
    const recover = () => {
      if (failedWatches.size > 0 || syncFailed || watching.size === 0) void run()
    }
    window.addEventListener('online', recover)
    window.addEventListener('focus', recover)
    return () => {
      controller.abort()
      window.removeEventListener('online', recover)
      window.removeEventListener('focus', recover)
      if (debounce !== undefined) clearTimeout(debounce)
    }
  }, [remote, root, sessionId, title])
  return state
}

/** 挂在资料插件常驻层：无需打开资料中心也能同步当前工作区文件。 */
export function OutputSyncMount({ sessions, remote, workspaces, activeSessionId }: {
  readonly sessions: SessionsService
  readonly remote: WorkspaceFilesRemote
  readonly workspaces?: WorkspacesService | undefined
  readonly activeSessionId?: SessionId | undefined
}) {
  const state = useSyncExternalStore(sessions.list.subscribe, sessions.list.getSnapshot)
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | undefined>()
  useEffect(() => {
    const selected = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === 'string') setSelectedWorkspaceId(event.detail)
    }
    window.addEventListener('yuanshu-doclib-workspace-selected', selected)
    return () => { window.removeEventListener('yuanshu-doclib-workspace-selected', selected) }
  }, [])
  const workspaceState = useSyncExternalStore(
    listener => workspaces?.list.subscribe(listener) ?? (() => {}),
    () => workspaces?.list.getSnapshot(),
  )
  const workspace = currentWorkspace(state, workspaces, selectedWorkspaceId)
  const active = activeSessionId === undefined ? undefined : state.byId[activeSessionId]
  const activeOwner = workspaceState?.items.find(item => activeSessionId !== undefined && item.sessionIds.includes(activeSessionId))
    ?? workspaceState?.items.find(item => item.path === active?.cwd)
  const target = selectedWorkspaceId === undefined && active?.cwd
    ? { root: active.cwd, sessionId: activeSessionId, title: activeOwner?.title }
    : workspace
  useOutputSync(remote, target?.root, target?.sessionId === undefined ? undefined : String(target.sessionId), target?.title)
  return null
}
