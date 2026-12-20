/** 桌宠待办气泡：展示真实待办筛选结果，数据由容器注入，纯展示组件。 */
import { useLocaleText, type LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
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
function dueLabel(dueAt: string | null, overdue: boolean, t: LocaleText): string {
  if (dueAt === null) return ''
  const time = Date.parse(dueAt)
  if (!Number.isFinite(time)) return ''
  const diffDays = Math.floor((time - Date.now()) / 86_400_000)
  if (overdue) return t('todo.dueOverdue')
  if (diffDays <= 0) return t('todo.dueToday')
  if (diffDays === 1) return t('todo.dueTomorrow')
  return t('todo.dueInDays', { days: diffDays })
}

/** 待办气泡：真实待办的只读列表，条目超出上限由容器截断。 */
export function PetTodoBubble({ status, reminder, entries, openCount, onRetry }: PetTodoBubbleProps) {
  const t = useLocaleText()
  const head = reminder !== undefined
    ? t(reminder.count > 1 ? 'todo.headCount' : 'todo.head', {
      label: t(reminder.overdue ? 'todo.headOverdue' : 'todo.headSoon'),
      title: reminder.title,
      count: reminder.count,
    })
    : t('todo.open', { count: openCount })
  return <div className={css.todoBubble} role="region" aria-label={t('todo.region')} onPointerDown={(event) => { event.stopPropagation() }}>
    <p className={css.todoBubbleHead}>{head}</p>
    {status === 'loading' && <p className={css.todoBubbleStatus} role="status">{t('todo.loading')}</p>}
    {status === 'failed' && <p className={css.todoBubbleStatus} role="alert">
      {t('todo.failed')} <button type="button" className={css.todoRetry} onClick={onRetry}>{t('todo.retry')}</button>
    </p>}
    {status === 'ready' && entries.length === 0 && <p className={css.todoBubbleStatus}>{t('todo.empty')}</p>}
    {status === 'ready' && entries.length > 0 && <ul className={css.todoList}>
      {entries.map(entry => <li key={entry.id} className={css.todoItem} data-overdue={entry.overdue || undefined}>
        <span className={css.todoTitle}>{entry.title}</span>
        {entry.dueAt !== null && <span className={css.todoDue}>{dueLabel(entry.dueAt, entry.overdue, t)}</span>}
      </li>)}
    </ul>}
    {openCount > entries.length && <p className={css.todoMore}>{t('todo.more', { count: openCount - entries.length })}</p>}
  </div>
}
