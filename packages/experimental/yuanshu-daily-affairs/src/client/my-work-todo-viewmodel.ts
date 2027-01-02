/**
 * 待办汇总表格视图模型：把插件待办与本机待办合并为统一事项行，
 * 计算状态/类型筛选、概览统计与最近关注，纯函数不依赖 React 或网络。
 */
import type { TodoItem } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkItemsSourceEntry } from './my-work-items-model.ts'
import { buildMyWorkAggregateModel } from './my-work-items-viewmodel.ts'
import type {
  MyWorkTodoAttention,
  MyWorkTodoFilterOption,
  MyWorkTodoKpi,
  MyWorkTodoLifecycle,
  MyWorkTodoModel,
  MyWorkTodoRow,
  MyWorkTodoStatusFilter,
} from './my-work-todo-model.ts'

/** 构造待办汇总表格视图的选项。 */
export interface BuildMyWorkTodoOptions {
  readonly entries: readonly MyWorkItemsSourceEntry[]
  readonly localTodos: readonly TodoItem[]
  readonly loading?: boolean | undefined
  readonly localFailed?: boolean | undefined
  readonly statusFilter?: MyWorkTodoStatusFilter | undefined
  readonly sourceFilter?: string | undefined
  readonly query?: string | undefined
  readonly today?: string | undefined
}

const LIFECYCLE_LABELS: Readonly<Record<MyWorkTodoLifecycle, string>> = {
  overdue: '已逾期', today: '今日到期', pending: '待跟进', done: '已完成',
}

const LIFECYCLE_ORDER: Readonly<Record<MyWorkTodoLifecycle, number>> = {
  overdue: 0, today: 1, pending: 2, done: 3,
}

function beijingToday(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
}

function dateOnly(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) return trimmed
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/iu.test(trimmed) || !Number.isFinite(Date.parse(trimmed))) {
    return /^\d{4}-\d{2}-\d{2}/u.test(trimmed) ? trimmed.slice(0, 10) : undefined
  }
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date(trimmed))
}

function lifecycleOf(done: boolean, dueDate: string | undefined, today: string): MyWorkTodoLifecycle {
  if (done) return 'done'
  if (dueDate !== undefined && dueDate < today) return 'overdue'
  if (dueDate !== undefined && dueDate === today) return 'today'
  return 'pending'
}

function rowMatchesQuery(row: MyWorkTodoRow, needle: string): boolean {
  if (needle === '') return true
  return [row.title, row.sourceLabel, row.businessStatus, row.lifecycleLabel, row.summary, row.meta, row.dueDate ?? '']
    .some(text => text.toLowerCase().includes(needle))
}

function sourceLabelOf(title: string): string {
  const trimmed = title.replace(/待办$/u, '')
  return trimmed === '' ? title : trimmed
}

function loadingModel(): MyWorkTodoModel {
  return {
    loading: true,
    rows: [],
    statusFilter: 'all',
    sourceFilter: 'all',
    query: '',
    statusFilters: [],
    sourceFilters: [],
    kpis: [],
    attention: [],
    incompleteCount: 0,
    sourceCount: 0,
    localFailed: false,
    emptyText: '正在汇总各工作台待办……',
  }
}

/**
 * 构造待办汇总表格视图模型。
 * @param options - 插件待办来源、本机待办、加载状态与当前筛选条件。
 * @returns 表格行、筛选项、概览卡片与最近关注。
 */
export function buildMyWorkTodoModel(options: BuildMyWorkTodoOptions): MyWorkTodoModel {
  if (options.loading === true) return loadingModel()
  const today = options.today ?? beijingToday()
  const query = options.query ?? ''
  const needle = query.trim().toLowerCase()
  const sources = options.entries.filter(entry => entry.contribution.items !== undefined)
  const aggregate = buildMyWorkAggregateModel(options.entries)
  const pluginRows: MyWorkTodoRow[] = aggregate.groups.flatMap(group => group.items.map((item) => {
    const dueDate = dateOnly(item.dueDate)
    const lifecycle = lifecycleOf(item.done, dueDate, today)
    return {
      key: item.key,
      title: item.title,
      sourceKey: item.contributionId,
      sourceLabel: sourceLabelOf(item.contributionTitle),
      businessStatus: item.status,
      lifecycle,
      lifecycleLabel: LIFECYCLE_LABELS[lifecycle],
      dueDate,
      summary: item.summary,
      meta: item.meta,
      tone: item.tone,
      panelId: item.panelId,
      done: item.done,
    }
  }))
  const localRows: MyWorkTodoRow[] = options.localTodos.map((item) => {
    const dueDate = dateOnly(item.dueAt)
    const lifecycle = lifecycleOf(item.done, dueDate, today)
    return {
      key: `local:${item.id}`,
      title: item.title,
      sourceKey: 'local',
      sourceLabel: '本机',
      businessStatus: item.done ? '已完成' : '本机待办',
      lifecycle,
      lifecycleLabel: LIFECYCLE_LABELS[lifecycle],
      dueDate,
      summary: item.note ?? '',
      meta: '',
      tone: item.done ? 'ok' : lifecycle === 'overdue' ? 'warn' : 'neutral',
      localId: item.id,
      done: item.done,
    }
  })
  const allRows = [...pluginRows, ...localRows].sort((left, right) =>
    LIFECYCLE_ORDER[left.lifecycle] - LIFECYCLE_ORDER[right.lifecycle]
    || (left.dueDate ?? '9999-12-31').localeCompare(right.dueDate ?? '9999-12-31')
    || left.title.localeCompare(right.title, 'zh-CN', { numeric: true }))
  const sourceCounts = new Map<string, { label: string; count: number }>()
  for (const row of allRows) {
    const entry = sourceCounts.get(row.sourceKey) ?? { label: row.sourceLabel, count: 0 }
    entry.count += 1
    sourceCounts.set(row.sourceKey, entry)
  }
  const sourceFilters: MyWorkTodoFilterOption[] = [
    { id: 'all', label: '全部类型', count: allRows.length },
    ...[...sourceCounts.entries()].map(([id, value]) => ({ id, label: value.label, count: value.count })),
  ]
  const requestedSource = options.sourceFilter ?? 'all'
  const sourceFilter = sourceFilters.some(option => option.id === requestedSource) ? requestedSource : 'all'
  const sourceRows = allRows.filter(row => sourceFilter === 'all' || row.sourceKey === sourceFilter)
  const searchedRows = sourceRows.filter(row => rowMatchesQuery(row, needle))
  const openRows = allRows.filter(row => !row.done)
  const overdueCount = allRows.filter(row => row.lifecycle === 'overdue').length
  const todayCount = allRows.filter(row => row.lifecycle === 'today').length
  const doneCount = allRows.filter(row => row.done).length
  const statusFilters: MyWorkTodoFilterOption[] = [
    { id: 'all', label: '全部事项', count: searchedRows.length },
    { id: 'pending', label: '待跟进', count: searchedRows.filter(row => !row.done).length },
    { id: 'today', label: '今日到期', count: searchedRows.filter(row => row.lifecycle === 'today').length },
    { id: 'overdue', label: '已逾期', count: searchedRows.filter(row => row.lifecycle === 'overdue').length },
    { id: 'done', label: '已完成', count: searchedRows.filter(row => row.done).length },
  ]
  const requestedStatus = options.statusFilter ?? 'all'
  const statusFilter: MyWorkTodoStatusFilter = statusFilters.some(option => option.id === requestedStatus)
    ? requestedStatus : 'all'
  const visibleRows = searchedRows.filter((row) => {
    if (statusFilter === 'all') return true
    if (statusFilter === 'pending') return !row.done
    if (statusFilter === 'done') return row.done
    return row.lifecycle === statusFilter
  })
  const kpis: MyWorkTodoKpi[] = [
    {
      key: 'open', label: '待跟进事项', value: `${openRows.length} 项`,
      detail: `今日到期 ${todayCount} 项 · 逾期 ${overdueCount} 项`,
      tone: overdueCount > 0 || todayCount > 0 ? 'warning' : 'neutral',
    },
    {
      key: 'done', label: '已完成事项', value: `${doneCount} 项`,
      detail: `共 ${allRows.length} 项 · 未完成 ${openRows.length} 项`, tone: 'success',
    },
    {
      key: 'overdue', label: '已逾期事项', value: `${overdueCount} 项`,
      detail: overdueCount > 0 ? '请优先处理' : '暂无逾期事项', tone: overdueCount > 0 ? 'danger' : 'neutral',
    },
    {
      key: 'today', label: '今日到期', value: `${todayCount} 项`,
      detail: todayCount > 0 ? '今日截止' : '今日暂无到期', tone: todayCount > 0 ? 'warning' : 'neutral',
    },
  ]
  const attention: MyWorkTodoAttention[] = searchedRows.filter(row => !row.done).slice(0, 3).map(row => ({
    key: row.key,
    sourceLabel: row.sourceLabel,
    title: row.title,
    summary: row.summary === '' ? (row.businessStatus === '' ? row.meta : row.businessStatus) : row.summary,
    meta: [
      row.businessStatus,
      row.dueDate === undefined ? '' : `截止 ${row.dueDate}`,
    ].filter(part => part !== '').join(' · '),
    panelId: row.panelId,
  }))
  const incompleteCount = sources.filter(entry => entry.data.state !== 'ready').length
  const emptyText = visibleRows.length > 0
    ? ''
    : allRows.length === 0
      ? (incompleteCount > 0 ? '部分来源未就绪，当前暂无可汇总的待办事项。' : '当前没有待处理的待办事项。')
      : '当前筛选条件下没有匹配的待办事项。'
  return {
    loading: false,
    rows: visibleRows,
    statusFilter,
    sourceFilter,
    query,
    statusFilters,
    sourceFilters,
    kpis,
    attention,
    incompleteCount,
    sourceCount: sources.length,
    localFailed: options.localFailed === true,
    emptyText,
  }
}
