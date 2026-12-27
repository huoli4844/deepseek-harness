/** 首页待办时限分桶与排序：按超期、今日、7 天内、后续与未排期归类，不访问网络。 */
import { daysFromToday } from './hr-derived-utils.ts'

/** 待办时限分桶；用于首页筛选与优先级排序。 */
export type HrHomeTodoUrgency = 'overdue' | 'today' | 'week' | 'later' | 'unscheduled'

/** 待办时限筛选值；all 表示不过滤。 */
export type HrHomeTodoTimeFilter = 'all' | HrHomeTodoUrgency

/** 时限分桶中文标签。 */
export const HR_HOME_TODO_URGENCY_LABELS: Readonly<Record<HrHomeTodoUrgency, string>> = {
  overdue: '已超期',
  today: '今日到期',
  week: '7 天内',
  later: '后续',
  unscheduled: '未排期',
}

/** 超过该天数的超期待办归入历史积压，避免长期脏数据淹没有效待办。 */
export const HR_HOME_TODO_HISTORY_DAYS = 90

/**
 * 判断待办是否属于历史积压（超期超过 90 天）。
 * @param dueDate - 截止日期 YYYY-MM-DD；缺省无法判断时不归入历史积压。
 * @param today - 当前北京时间日期 YYYY-MM-DD。
 * @returns 是否归入历史积压。
 */
export function hrTodoStale(dueDate: string | undefined, today: string): boolean {
  if (dueDate === undefined) return false
  const days = daysFromToday(dueDate, today)
  return days !== undefined && days < -HR_HOME_TODO_HISTORY_DAYS
}

const URGENCY_RANK: Readonly<Record<HrHomeTodoUrgency, number>> = {
  overdue: 0,
  today: 1,
  week: 2,
  later: 3,
  unscheduled: 4,
}

/** 返回时限筛选的展示顺序。 */
export const HR_HOME_TODO_TIME_FILTERS: readonly HrHomeTodoTimeFilter[] = [
  'all', 'overdue', 'today', 'week', 'later', 'unscheduled',
]

/**
 * 计算单条待办的时限分桶。
 * @param overdue - 是否已超期。
 * @param dueDate - 截止日期 YYYY-MM-DD；缺省视为未排期。
 * @param today - 当前北京时间日期 YYYY-MM-DD。
 * @returns 对应的时限分桶。
 */
export function hrTodoUrgency(overdue: boolean, dueDate: string | undefined, today: string): HrHomeTodoUrgency {
  if (overdue) return 'overdue'
  if (dueDate === undefined) return 'unscheduled'
  if (dueDate === today) return 'today'
  const days = daysFromToday(dueDate, today)
  if (days === undefined) return 'unscheduled'
  return days <= 7 ? 'week' : 'later'
}

/**
 * 比较两条待办的紧迫程度：先按分桶，再按截止日期升序，未排期排在最后。
 * @param left - 左侧待办时限信息。
 * @param right - 右侧待办时限信息。
 * @returns 排序比较值。
 */
export function compareTodoUrgency(
  left: { readonly urgency: HrHomeTodoUrgency; readonly dueDate?: string | undefined },
  right: { readonly urgency: HrHomeTodoUrgency; readonly dueDate?: string | undefined },
): number {
  const rank = URGENCY_RANK[left.urgency] - URGENCY_RANK[right.urgency]
  if (rank !== 0) return rank
  return (left.dueDate ?? '9999-12-31').localeCompare(right.dueDate ?? '9999-12-31')
}
