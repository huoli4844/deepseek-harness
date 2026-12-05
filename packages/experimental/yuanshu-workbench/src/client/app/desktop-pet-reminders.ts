/** 从真实待办中选取一条需要提醒的事项，不制造演示提醒。 */
import type { TodoItem } from '../modules/todos/todos-model.ts'

export interface PetReminder { readonly id: string; readonly title: string; readonly overdue: boolean; readonly count: number }

/** 桌宠徽标展示全部未完成待办，与到期提醒的统计口径区分。 */
export function openTodoCount(items: readonly TodoItem[]): number {
  return items.filter(item => !item.done).length
}

/** 优先展示逾期待办，其次展示未来 24 小时内到期的待办。 */
export function petReminder(items: readonly TodoItem[], now: number): PetReminder | undefined {
  const due = items.flatMap((item) => {
    const time = item.dueAt === null ? NaN : Date.parse(item.dueAt)
    return !item.done && Number.isFinite(time) && time <= now + 86_400_000 ? [{ item, time }] : []
  }).sort((a, b) => a.time - b.time)
  const first = due[0]
  return first === undefined ? undefined : { id: first.item.id, title: first.item.title,
    overdue: first.time < now, count: due.length }
}
