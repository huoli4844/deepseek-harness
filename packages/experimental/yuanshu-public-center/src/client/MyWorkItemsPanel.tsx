/**
 * 待办汇总容器：并行读取所有提供待办数据源的插件贡献，交展示层统一呈现。
 *
 * 唯一持有插件待办加载状态与筛选状态的客户端模块；单个插件读取失败不影响其他插件。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  MyWorkContributionData,
  MyWorkContributionEntry,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { buildMyWorkAggregateModel } from './my-work-items-viewmodel.ts'
import { MyWorkItemsView } from './components/MyWorkItemsView.tsx'

/** 待办汇总容器属性。 */
export interface MyWorkItemsPanelProps {
  readonly contributions: readonly MyWorkContributionEntry[]
  readonly openPanel: (panelId: string) => boolean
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
 * @param props - 已注册的插件贡献与主面板跳转回调。
 * @returns 插件待办汇总视图。
 */
export function MyWorkItemsPanel({ contributions, openPanel }: MyWorkItemsPanelProps) {
  const sources = useMemo(
    () => contributions.filter(contribution => contribution.items !== undefined && isVisible(contribution)),
    [contributions],
  )
  const [dataBySource, setDataBySource] = useState<ReadonlyMap<string, MyWorkContributionData>>(() => new Map())
  const [reloadKey, setReloadKey] = useState(0)
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const initial = new Map<string, MyWorkContributionData>()
    for (const contribution of sources) initial.set(contribution.id, { state: 'loading', items: [] })
    setDataBySource(initial)
    for (const contribution of sources) {
      const items = contribution.items
      if (items === undefined) continue
      void Promise.resolve().then(() => items.load(controller.signal)).then((data) => {
        if (controller.signal.aborted) return
        setDataBySource(previous => new Map(previous).set(contribution.id, data))
      }, (error: unknown) => {
        if (controller.signal.aborted) return
        console.warn('[yuanshu] my-work aggregate load failed', contribution.id,
          error instanceof Error ? error.name : 'unknown error')
        setDataBySource(previous => new Map(previous).set(contribution.id, { state: 'failure', items: [] }))
      })
    }
    return () => { controller.abort() }
  }, [sources, reloadKey])
  const model = useMemo(() => buildMyWorkAggregateModel(
    sources.map(contribution => ({
      contribution,
      data: dataBySource.get(contribution.id) ?? { state: 'loading', items: [] },
    })),
    { filter, query },
  ), [sources, dataBySource, filter, query])
  const refresh = useCallback(() => { setReloadKey(value => value + 1) }, [])
  return <MyWorkItemsView model={model} onFilterChange={setFilter} onQueryChange={setQuery}
    onRefresh={refresh} onOpenPanel={openPanel} />
}
