/**
 * 待办汇总视图模型：合并各插件待办数据并应用插件筛选与关键词过滤。
 *
 * 纯函数，不依赖 React、网络或展示组件；缺失字段保持空串，由展示层决定显示占位符。
 */
import type { MyWorkContributionData } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type {
  MyWorkAggregateFilter,
  MyWorkAggregateGroup,
  MyWorkAggregateItem,
  MyWorkAggregateModel,
  MyWorkItemsSourceEntry,
} from './my-work-items-model.ts'

/** 构造待办汇总视图模型的选项。 */
export interface BuildMyWorkItemsOptions {
  readonly filter?: string | undefined
  readonly query?: string | undefined
  readonly loading?: boolean | undefined
}

function stateTextFor(data: MyWorkContributionData): string | undefined {
  if (data.state === 'loading') return data.loadingText ?? '正在读取待办……'
  if (data.state === 'denied') return data.deniedText ?? '当前账号无权查看该插件待办。'
  if (data.state === 'failure') return data.failureText ?? '待办读取失败，请稍后刷新重试。'
  return undefined
}

function toItems(entry: MyWorkItemsSourceEntry, panelId: string): readonly MyWorkAggregateItem[] {
  return entry.data.items.map(item => ({
    key: `${entry.contribution.id}:${item.id}`,
    contributionId: entry.contribution.id,
    contributionTitle: entry.contribution.title,
    panelId,
    title: item.title,
    status: item.status ?? '',
    summary: item.summary ?? '',
    meta: item.meta ?? '',
    tone: item.tone ?? 'neutral',
    ...(item.dueDate === undefined ? {} : { dueDate: item.dueDate }),
    done: item.done === true,
  }))
}

function matchesQuery(item: MyWorkAggregateItem, needle: string): boolean {
  if (needle === '') return true
  return [item.title, item.status, item.summary, item.meta].some(text => text.toLowerCase().includes(needle))
}

/**
 * 构造待办汇总视图模型。
 * @param entries - 各插件贡献及其待办读取结果。
 * @param options - 当前插件筛选与关键词。
 * @returns 分组后的待办事项、筛选项、统计值与空态说明。
 */
export function buildMyWorkAggregateModel(
  entries: readonly MyWorkItemsSourceEntry[],
  options: BuildMyWorkItemsOptions = {},
): MyWorkAggregateModel {
  const sources = entries.flatMap((entry) => {
    const source = entry.contribution.items
    return source === undefined ? [] : [{ entry, source }]
  })
  if (options.loading === true) {
    return {
      loading: true,
      filter: 'all',
      query: '',
      filters: [],
      groups: [],
      totalCount: undefined,
      sourceCount: sources.length,
      incompleteCount: sources.length,
      emptyText: '正在汇总各工作台待办……',
    }
  }
  const query = options.query ?? ''
  const needle = query.trim().toLowerCase()
  const totalCount = sources.every(({ entry }) => entry.data.state === 'ready')
    ? sources.reduce((sum, { entry }) => sum + entry.data.items.length, 0)
    : undefined
  const filters: MyWorkAggregateFilter[] = [
    { id: 'all', label: '全部', count: totalCount },
    ...sources
      .map(({ entry }) => ({
        id: entry.contribution.id,
        label: entry.contribution.title,
        count: entry.data.state === 'ready' ? entry.data.items.length : undefined,
      }))
      // 数量为 0 的插件不显示筛选页签，避免无待办的来源占用界面。
      .filter(option => option.count !== 0),
  ]
  const requested = options.filter ?? 'all'
  const filter = filters.some(option => option.id === requested) ? requested : 'all'
  const groups: MyWorkAggregateGroup[] = []
  for (const { entry, source } of sources) {
    if (filter !== 'all' && entry.contribution.id !== filter) continue
    const data = entry.data
    const stateText = stateTextFor(data)
    const items = data.state !== 'ready'
      ? []
      : toItems(entry, source.panelId).filter(item => matchesQuery(item, needle))
    // 就绪但无待办且未筛选该插件时隐藏空分组，避免待办汇总页堆叠多个空区块。
    if (data.state === 'ready' && items.length === 0 && (filter === 'all' || needle !== '')) continue
    groups.push({
      id: entry.contribution.id,
      title: entry.contribution.title,
      panelId: source.panelId,
      openLabel: source.openLabel,
      state: data.state,
      items,
      ...(stateText === undefined ? {} : { stateText }),
      ...(data.emptyText === undefined ? {} : { emptyText: data.emptyText }),
    })
  }
  const emptyText = sources.length === 0
    ? '当前没有已接入的插件待办数据。'
    : groups.length === 0
      ? (needle !== '' || filter !== 'all')
        ? '当前筛选条件下没有匹配的插件待办事项。'
        : '当前没有待处理的插件待办事项。'
      : ''
  return {
    loading: false,
    filter,
    query,
    filters,
    groups,
    totalCount,
    sourceCount: sources.length,
    incompleteCount: sources.filter(({ entry }) => entry.data.state !== 'ready').length,
    emptyText,
  }
}
