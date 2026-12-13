/** 桌宠待办气泡：展示真实待办筛选结果，数据由容器注入，纯展示组件。 */
import css from './avatar.module.css'

/** 气泡单条待办：容器已经过筛选与逾期标记。 */
export interface PetTodoEntry {
  readonly id: string
  readonly title: string
  readonly dueAt: string | null
  readonly overdue: boolean
}

/** 气泡头部提醒：与旧桌宠提醒同口径（逾期优先，其次 24 小时内到期）。 */
export interface PetTodoReminder {
  readonly title: string
  readonly overdue: boolean
  readonly count: number
}

/** 待办气泡展示输入：加载状态、提醒、条目与未完成总数。 */
export interface PetTodoBubbleProps {
  readonly status: 'loading' | 'ready' | 'failed'
  readonly reminder?: PetTodoReminder | undefined
  readonly entries: readonly PetTodoEntry[]
  readonly openCount: number
  readonly onRetry: () => void
}

/** 到期时间的用户可读文案：今天/明天/逾期天数，无法解析时省略。 */
function dueLabel(dueAt: string | null, overdue: boolean): string {
  if (dueAt === null) return ''
  const time = Date.parse(dueAt)
  if (!Number.isFinite(time)) return ''
  const diffDays = Math.floor((time - Date.now()) / 86_400_000)
  if (overdue) return '已逾期'
  if (diffDays <= 0) return '今天到期'
  if (diffDays === 1) return '明天到期'
  return `${diffDays} 天后到期`
}

/** 待办气泡：真实待办的只读列表，条目超出上限由容器截断。 */
export function PetTodoBubble({ status, reminder, entries, openCount, onRetry }: PetTodoBubbleProps) {
  return <div className={css.todoBubble} role="region" aria-label="待办事项" onPointerDown={(event) => { event.stopPropagation() }}>
    <p className={css.todoBubbleHead}>
      {reminder !== undefined
        ? <>{reminder.overdue ? '待办已逾期' : '待办即将到期'}：{reminder.title}{reminder.count > 1 ? `（共 ${reminder.count} 项）` : ''}</>
        : `未完成待办 ${openCount} 项`}
    </p>
    {status === 'loading' && <p className={css.todoBubbleStatus} role="status">正在读取待办…</p>}
    {status === 'failed' && <p className={css.todoBubbleStatus} role="alert">
      待办读取失败 <button type="button" className={css.todoRetry} onClick={onRetry}>重试</button>
    </p>}
    {status === 'ready' && entries.length === 0 && <p className={css.todoBubbleStatus}>暂无近期到期待办</p>}
    {status === 'ready' && entries.length > 0 && <ul className={css.todoList}>
      {entries.map(entry => <li key={entry.id} className={css.todoItem} data-overdue={entry.overdue || undefined}>
        <span className={css.todoTitle}>{entry.title}</span>
        {entry.dueAt !== null && <span className={css.todoDue}>{dueLabel(entry.dueAt, entry.overdue)}</span>}
      </li>)}
    </ul>}
    {openCount > entries.length && <p className={css.todoMore}>还有 {openCount - entries.length} 项，回工作台查看全部</p>}
  </div>
}
