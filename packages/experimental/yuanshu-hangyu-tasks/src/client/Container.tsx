/** 航宇待办一级页面；只消费本插件提供的数据与操作。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Panel } from './Panel.tsx'
import { defaultColumnWidths, todoViewModel } from './viewmodel.ts'
import { deleteHangyuTodo, fetchHangyuTodos, patchHangyuTodo } from './source.ts'
import type { HangyuTodoItem, HangyuTodoPatch, Selection } from './model.ts'

/** 显示航宇独立待办清单。 */
export function Container() {
  const [items, setItems] = useState<readonly HangyuTodoItem[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const locked = useRef(false)
  const [selection, select] = useState<Selection>({})
  const [editing, edit] = useState<string>()
  const [widths, resize] = useState<readonly number[]>()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (editing) return
    const timer = setInterval(() => { setNow(Date.now()) }, 30000)
    return () => { clearInterval(timer) }
  }, [editing])
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setItems(await fetchHangyuTodos(signal))
      setState('ready')
    } catch {
      if (signal?.aborted !== true) setState('failed')
    }
  }, [])

  useEffect(() => {
    const lifetime = new AbortController()
    void load(lifetime.signal)
    return () => { lifetime.abort() }
  }, [load])

  const update = useCallback(async (item: HangyuTodoItem, patch: HangyuTodoPatch): Promise<void> => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError(undefined)
    try {
      const updated = await patchHangyuTodo(item.id, patch)
      if (updated?.id !== item.id) throw new Error('待办已不存在')
      setItems(current => current.map(row => row.id === updated.id ? updated : row))
      edit(undefined)
    } catch { setError('更新失败，请刷新后重试。') }
    finally { locked.current = false; setBusy(false) }
  }, [])
  const remove = useCallback(async (item: HangyuTodoItem): Promise<void> => {
    if (locked.current || !window.confirm(`删除待办“${item.title}”？`)) return
    locked.current = true
    setBusy(true)
    setError(undefined)
    try {
      if (!await deleteHangyuTodo(item.id)) throw new Error('删除失败')
      setItems(current => current.filter(row => row.id !== item.id))
    } catch { setError('删除失败，待办已保留，请重试。') }
    finally { locked.current = false; setBusy(false) }
  }, [])
  const refresh = useCallback(() => { setError(undefined); setState('loading'); void load() }, [load])
  const changeEditor = useCallback((id?: string) => { edit(id); setError(undefined) }, [])
  const toggle = useCallback((item: HangyuTodoItem) => update(item, { done: !item.done }), [update])
  const value = todoViewModel(items, selection, now)
  return <Panel value={value} state={state} busy={busy} error={error}
    select={select} widths={widths ?? defaultColumnWidths(value)} resize={resize} editing={editing} edit={changeEditor}
    onRefresh={refresh} onToggle={toggle} onRemove={remove} save={update} />
}
