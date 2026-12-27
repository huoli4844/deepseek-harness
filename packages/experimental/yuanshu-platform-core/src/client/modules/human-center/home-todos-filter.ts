/** 首页待办归属拆分与时限筛选：计算我的/公共待办、展开可见行与时限数量，不访问网络。 */
import type { HrHomeTodoGroup } from './home-todos-viewmodel.ts'
import type { HrHomeTodoTimeFilter, HrHomeTodoUrgency } from './home-todos-urgency.ts'
import { compareTodoUrgency, HR_HOME_TODO_URGENCY_LABELS } from './home-todos-urgency.ts'

/** 折叠时当前分类展示的代表性待办行数上限。 */
export const HR_HOME_TODO_PREVIEW_ROWS = 4

/** 今日待办按当前员工归属拆分后的结果。 */
export interface HrHomeTodoOwnershipSplit {
  readonly mine: readonly HrHomeTodoGroup[]
  readonly public: readonly HrHomeTodoGroup[]
}

/** 待办表格中的一行及其所属分组。 */
export interface HrHomeTodoVisibleRow {
  readonly group: HrHomeTodoGroup
  readonly item: HrHomeTodoGroup['items'][number]
}

/** 待办各时限分桶的数量与展示标签。 */
export interface HrHomeTodoUrgencyCount {
  readonly urgency: HrHomeTodoTimeFilter
  readonly label: string
  readonly count: number
}

function selectGroupItems(
  groups: readonly HrHomeTodoGroup[],
  keep: (item: HrHomeTodoGroup['items'][number]) => boolean,
): readonly HrHomeTodoGroup[] {
  return groups.flatMap((group) => {
    const items = group.items.filter(keep)
    if (items.length === 0) return []
    return [{ ...group, items, count: items.length, overdueCount: items.filter(item => item.overdue).length }]
  })
}

function groupSubset(
  groups: readonly HrHomeTodoGroup[],
  keep: (ownership: HrHomeTodoGroup['items'][number]['ownership']) => boolean,
): readonly HrHomeTodoGroup[] {
  return selectGroupItems(groups, item => keep(item.ownership))
}

/**
 * 仅保留未超过 90 天超期阈值的有效待办分组。
 * @param groups - 全部待办分组。
 * @returns 有效待办分组。
 */
export function hrHomeTodoActiveGroups(groups: readonly HrHomeTodoGroup[]): readonly HrHomeTodoGroup[] {
  return selectGroupItems(groups, item => !item.stale)
}

/**
 * 仅保留超期超过 90 天的历史积压分组。
 * @param groups - 全部待办分组。
 * @returns 历史积压分组。
 */
export function hrHomeTodoHistoryGroups(groups: readonly HrHomeTodoGroup[]): readonly HrHomeTodoGroup[] {
  return selectGroupItems(groups, item => item.stale)
}

/**
 * 按当前员工归属把待办分组拆成“我的待办”与“岗位公共待办”。
 * @param groups - 待办分组，条目标记为 mine、other 或 public。
 * @returns 个人待办分组与非个人待办分组。
 */
export function hrHomeTodoOwnershipGroups(groups: readonly HrHomeTodoGroup[]): HrHomeTodoOwnershipSplit {
  return {
    mine: groupSubset(groups, ownership => ownership === 'mine'),
    public: groupSubset(groups, ownership => ownership !== 'mine'),
  }
}

/**
 * 展开或折叠时列出可展示的待办行。
 * @param groups - 单个分类下的待办分组。
 * @param expanded - 是否展示全量条目。
 * @returns 按分组顺序排列的待办行。
 */
export function hrHomeTodoVisibleRows(
  groups: readonly HrHomeTodoGroup[],
  expanded: boolean,
): readonly HrHomeTodoVisibleRow[] {
  const rows = groups.flatMap(group => group.items.map(item => ({ group, item })))
  return expanded ? rows : rows.slice(0, HR_HOME_TODO_PREVIEW_ROWS)
}

/**
 * 汇总各时限分桶数量，供筛选项显示计数。
 * @param groups - 待办分组。
 * @returns 按固定顺序排列的筛选项数量。
 */
export function hrHomeTodoUrgencyCounts(groups: readonly HrHomeTodoGroup[]): readonly HrHomeTodoUrgencyCount[] {
  const counts: Record<HrHomeTodoUrgency, number> = {
    overdue: 0, today: 0, week: 0, later: 0, unscheduled: 0,
  }
  for (const group of groups) {
    for (const item of group.items) counts[item.urgency] += 1
  }
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0)
  return [
    { urgency: 'all' as const, label: '全部', count: total },
    ...(Object.keys(HR_HOME_TODO_URGENCY_LABELS) as HrHomeTodoUrgency[]).map(urgency => ({
      urgency, label: HR_HOME_TODO_URGENCY_LABELS[urgency], count: counts[urgency],
    })),
  ]
}

/** 待办分组数量汇总。 */
export interface HrHomeTodoSummaryCounts {
  readonly active: number
  readonly overdue: number
  readonly todayDue: number
  readonly history: number
}

/**
 * 汇总有效待办与历史积压数量；有效待办不含超期超过 90 天的历史积压。
 * @param groups - 全部待办分组。
 * @returns 有效待办、有效超期、今日到期与历史积压数量。
 */
export function hrHomeTodoSummaryCounts(groups: readonly HrHomeTodoGroup[]): HrHomeTodoSummaryCounts {
  let active = 0; let overdue = 0; let todayDue = 0; let history = 0
  for (const group of groups) {
    for (const item of group.items) {
      if (item.stale) { history += 1; continue }
      active += 1
      if (item.overdue) overdue += 1
      if (item.urgency === 'today') todayDue += 1
    }
  }
  return { active, overdue, todayDue, history }
}

/**
 * 展开待办分组并按时限筛选与排序；默认按紧迫程度排序。
 * @param groups - 待办分组。
 * @param filter - 时限筛选；all 展示全部。
 * @param expanded - 是否展示全量；折叠时截断为预览行数。
 * @returns 过滤并按紧迫程度排序后的行。
 */
export function hrHomeTodoFilteredRows(
  groups: readonly HrHomeTodoGroup[],
  filter: HrHomeTodoTimeFilter,
  expanded: boolean,
): readonly HrHomeTodoVisibleRow[] {
  const rows = groups.flatMap(group => group.items.map(item => ({ group, item })))
    .filter(row => filter === 'all' || row.item.urgency === filter)
    .sort((left, right) => compareTodoUrgency(left.item, right.item))
  return expanded ? rows : rows.slice(0, HR_HOME_TODO_PREVIEW_ROWS)
}
