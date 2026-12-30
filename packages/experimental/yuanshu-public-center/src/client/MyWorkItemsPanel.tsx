/**
 * 待办汇总容器：复用共享加载器读取所有提供待办数据源的插件贡献，全部来源完成后一次性呈现。
 *
 * 唯一持有待办汇总筛选状态的客户端模块；加载器由 MyWorkPanel 持有，概览区块与待办汇总页
 * 共用同一组请求，切换页签不重复加载；单个插件读取失败不影响其他插件。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  MyWorkContributionData,
  MyWorkContributionEntry,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import {
  createMyWorkContributionLoader,
  type MyWorkContributionLoader,
} from './my-work-contribution-loader.ts'
import { buildMyWorkAggregateModel } from './my-work-items-viewmodel.ts'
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
 * 渲染插件待办汇总页。
 * @param props - 已注册的插件贡献、主面板跳转回调与可选共享加载器。
 * @returns 插件待办汇总视图。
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
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    const loadAll = async (): Promise<void> => {
      const results = await Promise.allSettled(sources.map(async contribution => (
        [contribution.id, await ownedLoader.load(contribution)] as const
      )))
      if (controller.signal.aborted) return
      const next = new Map<string, MyWorkContributionData>()
      for (const result of results) {
        if (result.status === 'fulfilled') next.set(result.value[0], result.value[1])
      }
      setDataBySource(next)
      setLoading(false)
    }
    void loadAll()
    return () => { controller.abort() }
  }, [sources, reloadKey, ownedLoader])
  const model = useMemo(() => buildMyWorkAggregateModel(
    sources.map(contribution => ({
      contribution,
      data: dataBySource.get(contribution.id) ?? { state: 'loading', items: [] },
    })),
    { filter, query, loading },
  ), [sources, dataBySource, filter, query, loading])
  const refresh = useCallback(() => {
    if (onRefresh === undefined) ownedLoader.invalidate()
    setReloadKey(value => value + 1)
    onRefresh?.()
  }, [onRefresh, ownedLoader])
  return <MyWorkItemsView model={model} onFilterChange={setFilter} onQueryChange={setQuery}
    onRefresh={refresh} onOpenPanel={openPanel} />
}
