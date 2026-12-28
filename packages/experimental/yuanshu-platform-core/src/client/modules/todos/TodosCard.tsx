/** 待办卡片：挂在「我的任务」页，展示本地待办并支持完成与删除。 */
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import css from './todos.module.css'
import { deleteTodo, fetchTodos, patchTodo } from './todos-source.ts'
import type { TodoItem } from './todos-model.ts'
import { dueText, isOverdue, sectionTodos } from './todos-viewmodel.ts'

/** 系统通知是否可用且已授权。 */
function notificationsGranted(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted'
}

/** 单条待办行，持有稳定的事件回调。 */
function TodoRow({ item, now, t, onToggle, onRemove }: {
  readonly item: TodoItem
  readonly now: number
  readonly t: WorkbenchT
  readonly onToggle: (item: TodoItem) => void
  readonly onRemove: (item: TodoItem) => void
}) {
  const toggle = useCallback(() => { onToggle(item) }, [item, onToggle])
  const remove = useCallback(() => { onRemove(item) }, [item, onRemove])
  return <li className={css.row} data-done={item.done}>
    <Button className={css.check} size="sm" variant="ghost"
      aria-label={item.done ? t('todos.reopen') : t('todos.markDone')}
      aria-pressed={item.done} onClick={toggle}>
      {item.done ? '✓' : ''}
    </Button>
    <span className={css.main}>
      <strong>{item.title}</strong>
      {item.note !== null && <small>{item.note}</small>}
    </span>
    <span className={css.due} data-overdue={isOverdue(item, now)}>{dueText(item, now, t)}</span>
    <Button className={css.remove} size="sm" variant="ghost" aria-label={t('todos.remove')}
      onClick={remove}>×</Button>
  </li>
}

/** 渲染待办卡片。 */
export function TodosCard({ t }: { readonly t: WorkbenchT }) {
  const [items, setItems] = useState<readonly TodoItem[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [notify, setNotify] = useState(notificationsGranted)

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setItems(await fetchTodos(signal))
      setState('ready')
    } catch (error) {
      if (signal?.aborted === true) return
      setState('failed')
      console.warn('[yuanshu-todos] load failed', error)
    }
  }, [])

  useEffect(() => {
    const lifetime = new AbortController()
    void load(lifetime.signal)
    return () => { lifetime.abort() }
  }, [load])

  const toggle = useCallback(async (item: TodoItem): Promise<void> => {
    const updated = await patchTodo(item.id, { done: !item.done, reminded: !item.done })
    if (updated) setItems(current => current.map(entry => entry.id === updated.id ? updated : entry))
  }, [])

  const remove = useCallback(async (item: TodoItem): Promise<void> => {
    if (await deleteTodo(item.id)) setItems(current => current.filter(entry => entry.id !== item.id))
  }, [])

  const toggleItem = useCallback((item: TodoItem) => { void toggle(item) }, [toggle])
  const removeItem = useCallback((item: TodoItem) => { void remove(item) }, [remove])

  const enableNotify = useCallback(() => {
    if (typeof Notification === 'undefined') return
    void Notification.requestPermission().then((permission) => { setNotify(permission === 'granted') })
  }, [])

  const refresh = useCallback(() => {
    setState('loading')
    void load()
  }, [load])

  const sections = sectionTodos(items)
  const now = Date.now()

  return (
    <section className={css.card}>
      <header className={css.header}>
        <h2>{t('todos.title')}</h2>
        <span className={css.count}>{t('todos.count', { count: sections.open.length })}</span>
        <span className={css.spacer} />
        {notify
          ? <span className={css.notifyOn}>{t('todos.notifyOn')}</span>
          : typeof Notification === 'undefined' ? null : (
            <Button size="sm" variant="outline" onClick={enableNotify}>{t('todos.enableNotify')}</Button>
          )}
        <Button size="sm" variant="ghost" onClick={refresh}>{t('todos.refresh')}</Button>
      </header>
      {state === 'failed' && <p className={css.error}>{t('todos.loadFailed')}</p>}
      {state === 'loading' && <p className={css.empty}>{t('todos.loading')}</p>}
      {state === 'ready' && (
        <ul className={css.list}>
          {sections.open.map(item => <TodoRow key={item.id} item={item} now={now} t={t} onToggle={toggleItem} onRemove={removeItem} />)}
          {sections.open.length === 0 && <li className={css.empty}>{t('todos.empty')}</li>}
        </ul>
      )}
    </section>
  )
}
