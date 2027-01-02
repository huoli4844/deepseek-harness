/**
 * 工作日历待办聚合：读取本机待办与各插件待办中带截止日期的条目，
 * 供工作日历在对应日期展示并跳转办理，不访问业务写接口。
 */
import { useEffect, useState } from 'react'
import {
  fetchTodos,
  type MyWorkContributionData,
  type MyWorkContributionEntry,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import {
  isMyWorkContributionVisible,
  type MyWorkContributionLoader,
} from './my-work-contribution-loader.ts'
import { buildMyWorkAggregateModel } from './my-work-items-viewmodel.ts'

/** 工作日历中的待办截止条目。 */
export interface CalendarTodoEntry {
  readonly key: string
  readonly date: string
  readonly time: string
  readonly title: string
  readonly kindLabel: string
  readonly tone: 'warn' | 'danger'
  readonly detail: string | undefined
  readonly panelId?: string | undefined
}

function calendarDateOnly(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) return trimmed
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/iu.test(trimmed) || !Number.isFinite(Date.parse(trimmed))) {
    return /^\d{4}-\d{2}-\d{2}/u.test(trimmed) ? trimmed.slice(0, 10) : undefined
  }
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date(trimmed))
}

async function loadLocalTodos(): Promise<readonly CalendarTodoEntry[]> {
  try {
    const items = await fetchTodos()
    return items.flatMap((item): readonly CalendarTodoEntry[] => {
      if (item.done) return []
      const date = calendarDateOnly(item.dueAt)
      if (date === undefined) return []
      return [{
        key: `local-todo-${item.id}`, date, time: '截止', title: item.title, kindLabel: '本机待办',
        tone: 'warn', detail: item.note ?? undefined,
      }]
    })
  } catch (_localTodosError) {
    // 本机待办读取失败时不阻塞日历其他事项展示。
    return []
  }
}

async function loadRemoteTodos(
  contributions: readonly MyWorkContributionEntry[],
  contributionLoader: MyWorkContributionLoader | undefined,
): Promise<readonly CalendarTodoEntry[]> {
  if (contributionLoader === undefined) return []
  const sources = contributions.filter(contribution =>
    contribution.items !== undefined && isMyWorkContributionVisible(contribution))
  if (sources.length === 0) return []
  const results = await Promise.allSettled(sources.map(async contribution => (
    [contribution.id, await contributionLoader.load(contribution)] as const
  )))
  const dataBySource = new Map<string, MyWorkContributionData>()
  for (const result of results) {
    if (result.status === 'fulfilled') dataBySource.set(result.value[0], result.value[1])
  }
  const aggregate = buildMyWorkAggregateModel(sources.map(contribution => ({
    contribution, data: dataBySource.get(contribution.id) ?? { state: 'loading', items: [] },
  })))
  return aggregate.groups.flatMap(group => group.items).flatMap((item): readonly CalendarTodoEntry[] => {
    if (item.done || item.dueDate === undefined) return []
    return [{
      key: `todo-${item.key}`, date: item.dueDate, time: '截止', title: item.title,
      kindLabel: item.contributionTitle.replace(/待办$/u, ''),
      tone: item.tone === 'warn' ? 'danger' : 'warn',
      detail: item.summary === '' ? item.status : item.summary,
      panelId: item.panelId,
    }]
  })
}

/**
 * 读取工作日历需要展示的待办截止条目。
 * @param contributions - 已注册的我的工作贡献。
 * @param contributionLoader - 共享待办加载器；未提供时只读取本机待办。
 * @returns 待办条目与加载状态。
 */
export function useCalendarTodos(
  contributions: readonly MyWorkContributionEntry[],
  contributionLoader: MyWorkContributionLoader | undefined,
): { readonly entries: readonly CalendarTodoEntry[]; readonly loading: boolean } {
  const [entries, setEntries] = useState<readonly CalendarTodoEntry[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    setLoading(true)
    void Promise.all([loadLocalTodos(), loadRemoteTodos(contributions, contributionLoader)]).then(([local, remote]) => {
      if (!active) return
      setEntries([...local, ...remote])
      setLoading(false)
    })
    return () => { active = false }
  }, [contributions, contributionLoader])
  return { entries, loading }
}
