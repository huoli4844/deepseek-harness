/** 形象、待办提供方与主动助理之间的实例级通道。 */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { TodoItem } from '../modules/todos/todos-model.ts'

/** 每个员工分别保存的提醒偏好。 */
export interface Preferences {
  enabled: boolean
  added: boolean
  soon: boolean
  overdue: boolean
  speak: boolean
  details: boolean
  quiet: boolean
  from: string
  to: string
}

function channel<T>(initial: T) {
  const store = createSnapshotStore(initial)
  return { getSnapshot: () => store.getSnapshot(), subscribe: (fn: () => void) => store.subscribe(fn),
    set: (value: T) => { store.set(value) } }
}

/** 只有当前租户的待办插件可以注册数据源。 */
export function createReminderChannel() {
  const source = channel<{
    open?: () => void
    read: (signal?: AbortSignal) => Promise<{ owner: string; data: TodoItem[] }>
  } | undefined>(undefined)
  const preferences = channel<Preferences | undefined>(undefined)
  const message = channel('')
  const visible = channel(false)
  const error = channel('')
  return { source, preferences, message, visible, error }
}
