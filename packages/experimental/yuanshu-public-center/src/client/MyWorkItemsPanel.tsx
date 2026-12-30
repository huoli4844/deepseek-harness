/**
 * 待办汇总容器：合并各插件待办与本机待办，统一排序、筛选并交给表格视图呈现。
 *
 * 加载器由 MyWorkPanel 持有，概览摘要与工作日历共用同一组请求；全部来源完成前保持
 * 单一加载状态，完成后一次性渲染。本机待办支持完成与删除，插件待办只读跳转办理。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  deleteTodo,
  fetchTodos,
  patchTodo,
  type MyWorkContributionData,
  type MyWorkContributionEntry,
  type TodoItem,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import {
  createMyWorkContributionLoader,
  type MyWorkContributionLoader,
} from './my-work-contribution-loader.ts'
import type { MyWorkTodoRow, MyWorkTodoStatusFilter } from './my-work-todo-model.ts'
import { buildMyWorkTodoModel } from './my-work-todo-viewmodel.ts'
import { MyWorkItemsView } from './components/MyWorkItemsView.tsx'

/** 待办汇总容器属性。 */
export interface MyWorkItemsPanelProps {
  readonly contributions: readonly MyWorkContributionEntry[]
  readonly openPanel: (panelId: string) => boolean
  readonly loader?: MyWorkContributionLoader | undefined
  /** 宿主刷新：清空共享缓存并刷新我的工作任务数据。 */
  readonly onRefresh?: (() => void) | undefined
}

function isVisible(contribution: MyWorkContributionEntry): boolean {
  if (contribution.visible === undefined) return true
  try {
    return contribution.visible()
  } catch (_visibilityError) {
    // 可见性判断失败时隐藏该贡献，避免影响待办汇总其他插件。
    return false
  }
}

/**
 * 渲染待办汇总页。
 * @param props - 已注册的插件贡献、主面板跳转回调与可选共享加载器。
 * @returns 插件与本机待办汇总视图。
 */
export function MyWorkItemsPanel({ contributions, openPanel, loader, onRefresh }: MyWorkItemsPanelProps) {
  const sources = useMemo(
    () => contributions.filter(contribution => contribution.items !== undefined && isVisible(contribution)),
    [contributions],
  )
  const ownedLoader = useMemo(() => loader ?? createMyWorkContributionLoader(), [loader])
  useEffect(() => () => {
    if (loader === undefined) ownedLoader.dispose()
  }, [loader, ownedLoader])
  const [dataBySource, setDataBySource] = useState<ReadonlyMap<string, MyWorkContributionData>>(() => new Map())
  const [localTodos, setLocalTodos] = useState<readonly TodoItem[]>([])
  const [localFailed, setLocalFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [statusFilter, setStatusFilter] = useState<MyWorkTodoStatusFilter>('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    const loadLocal = fetchTodos().then(
      items => ({ items, failed: false }),
      () => ({ items: [] as readonly TodoItem[], failed: true }),
    )
    const loadAll = async (): Promise<void> => {
      const [results, local] = await Promise.all([
        Promise.allSettled(sources.map(async contribution => (
          [contribution.id, await ownedLoader.load(contribution)] as const
        ))),
        loadLocal,
      ])
      if (controller.signal.aborted) return
      const next = new Map<string, MyWorkContributionData>()
      for (const result of results) {
        if (result.status === 'fulfilled') next.set(result.value[0], result.value[1])
      }
      setDataBySource(next)
      setLocalTodos(local.items)
      setLocalFailed(local.failed)
      setLoading(false)
    }
    void loadAll()
    return () => { controller.abort() }
  }, [sources, reloadKey, ownedLoader])
  const model = useMemo(() => buildMyWorkTodoModel({
    entries: sources.map(contribution => ({
      contribution,
      data: dataBySource.get(contribution.id) ?? { state: 'loading', items: [] },
    })),
    localTodos,
    loading,
    localFailed,
    statusFilter,
    sourceFilter,
    query,
  }), [sources, dataBySource, localTodos, loading, localFailed, statusFilter, sourceFilter, query])
  const refresh = useCallback(() => {
    if (onRefresh === undefined) ownedLoader.invalidate()
    setReloadKey(value => value + 1)
    onRefresh?.()
  }, [onRefresh, ownedLoader])
  const toggleLocal = useCallback((row: MyWorkTodoRow) => {
    if (row.localId === undefined) return
    const id = row.localId
    void patchTodo(id, { done: !row.done, reminded: !row.done }).then((updated) => {
      if (updated === undefined) return
      setLocalTodos(previous => previous.map(item => item.id === updated.id ? updated : item))
    }, (error: unknown) => {
      console.warn('[yuanshu] local todo update failed', error instanceof Error ? error.name : 'unknown error')
    })
  }, [])
  const removeLocal = useCallback((row: MyWorkTodoRow) => {
    if (row.localId === undefined) return
    const id = row.localId
    void deleteTodo(id).then((removed) => {
      if (removed) setLocalTodos(previous => previous.filter(item => item.id !== id))
    }, (error: unknown) => {
      console.warn('[yuanshu] local todo remove failed', error instanceof Error ? error.name : 'unknown error')
    })
  }, [])
  return <MyWorkItemsView model={model} onStatusChange={setStatusFilter} onSourceChange={setSourceFilter}
    onQueryChange={setQuery} onRefresh={refresh} onOpenPanel={openPanel}
    onToggleLocal={toggleLocal} onDeleteLocal={removeLocal} />
}
