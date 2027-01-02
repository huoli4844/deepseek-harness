/**
 * 我的工作概览待办摘要：通过共享加载器聚合各插件待办，只展示少量代表事项，
 * 完整列表由「待办汇总」页签承载，避免概览堆叠全部插件卡片。
 */
import { useEffect, useMemo, useState } from 'react'
import type {
  MyWorkContributionData,
  MyWorkContributionEntry,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkContributionLoader } from '../my-work-contribution-loader.ts'
import { buildMyWorkAggregateModel } from '../my-work-items-viewmodel.ts'
import { SectionCard } from './Primitives.tsx'
import css from '../public-center.module.css'

const PREVIEW_LIMIT = 4

function isVisible(contribution: MyWorkContributionEntry): boolean {
  if (contribution.visible === undefined) return true
  try {
    return contribution.visible()
  } catch (_visibilityError) {
    // 可见性判断失败时隐藏该贡献，避免影响概览其他内容。
    return false
  }
}

/**
 * 渲染跨插件待办摘要与进入待办汇总页的入口。
 * @param props - 提供待办数据源的贡献、共享加载器、主面板跳转与切换待办汇总页回调。
 * @returns 待办摘要区块。
 */
export function MyWorkTodoSummary({ contributions, contributionLoader, openPanel, onOpenTodoList }: {
  readonly contributions: readonly MyWorkContributionEntry[]
  readonly contributionLoader: MyWorkContributionLoader
  readonly openPanel: (panelId: string) => boolean
  readonly onOpenTodoList: () => void
}) {
  const sources = useMemo(
    () => contributions.filter(contribution => contribution.items !== undefined && isVisible(contribution)),
    [contributions],
  )
  const [dataBySource, setDataBySource] = useState<ReadonlyMap<string, MyWorkContributionData>>(() => new Map())
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    setLoading(true)
    const loadAll = async (): Promise<void> => {
      const results = await Promise.allSettled(sources.map(async contribution => (
        [contribution.id, await contributionLoader.load(contribution)] as const
      )))
      if (!active) return
      const next = new Map<string, MyWorkContributionData>()
      for (const result of results) {
        if (result.status === 'fulfilled') next.set(result.value[0], result.value[1])
      }
      setDataBySource(next)
      setLoading(false)
    }
    void loadAll()
    return () => { active = false }
  }, [sources, contributionLoader])
  const model = useMemo(() => buildMyWorkAggregateModel(
    sources.map(contribution => ({
      contribution,
      data: dataBySource.get(contribution.id) ?? { state: 'loading', items: [] },
    })),
    { loading },
  ), [sources, dataBySource, loading])
  const items = useMemo(() => model.groups.flatMap(group => group.items), [model.groups])
  const pluginCounts = model.groups.filter(group => group.state === 'ready' && group.items.length > 0)
  return (
    <SectionCard title="待办摘要">
      {model.loading
        ? <p className={css.myWorkEmpty}>正在汇总各工作台待办……</p>
        : (
          <div className={css.stackTight}>
            <div className={css.todoSummaryMeta}>
              <span>共 <strong>{model.totalCount === undefined ? '— — —' : model.totalCount}</strong> 项待办</span>
              {pluginCounts.map(group => (
                <span key={group.id} className={css.todoSummaryChip}>{group.title} {group.items.length}</span>
              ))}
              {model.incompleteCount > 0 && (
                <span className={css.todoSummaryWarn}>{model.incompleteCount} 个来源未就绪</span>
              )}
            </div>
            {items.length === 0
              ? <p className={css.myWorkEmpty}>{model.emptyText === '' ? '当前没有待处理的跨工作台事项。' : model.emptyText}</p>
              : (
                <ul className={css.todoSummaryList} aria-label="待办摘要列表">
                  {items.slice(0, PREVIEW_LIMIT).map(item => (
                    <li key={item.key}>
                      <button type="button" className={css.todoSummaryItem}
                        onClick={() => { openPanel(item.panelId) }}>
                        <span className={css.todoSummaryRow}>
                          <span className={css.todoSummaryPlugin}>{item.contributionTitle.replace(/待办$/u, '')}</span>
                          <span className={css.todoSummaryTitle}>{item.title}</span>
                          {item.status !== '' && (
                            <span className={css.tag} data-tone={item.tone}>{item.status}</span>
                          )}
                        </span>
                        {item.summary !== '' && <span className={css.todoSummarySummary}>{item.summary}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            {model.sourceCount > 0 && (
              <div className={css.todoSummaryFoot}>
                {items.length > PREVIEW_LIMIT && (
                  <span className={css.todoSummaryMore}>其余 {items.length - PREVIEW_LIMIT} 项请在待办汇总查看</span>
                )}
                <button type="button" className={css.actionButton} onClick={onOpenTodoList}>查看全部待办</button>
              </div>
            )}
          </div>
        )}
    </SectionCard>
  )
}
