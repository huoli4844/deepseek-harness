/**
 * 工作台日程容器：编排只读投影的加载、刷新、身份切换丢弃，以及月历导航与事项选中。
 *
 * 唯一持有工作台日程加载与页面交互状态的客户端模块；不提供任何写操作。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { calendarToday, isoOf } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchCalendarSnapshot, WorkbenchCalendarSource } from './model.ts'
import { createLiveWorkbenchCalendarSource } from './source.ts'
import {
  buildWorkbenchCalendarAgenda,
  buildWorkbenchCalendarViewModel,
  defaultWorkbenchCalendarMonth,
  shiftMonthKey,
  type WorkbenchCalendarViewMode,
  type WorkbenchCalendarViewState,
} from './viewmodel.ts'
import { WorkbenchCalendarView } from './components/WorkbenchCalendarView.tsx'

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'login-required' }
  | { readonly kind: 'failure' }
  | { readonly kind: 'ready'; readonly snapshot: WorkbenchCalendarSnapshot }

/** 工作台日程容器属性；数据源可注入以便测试。 */
export interface WorkbenchCalendarProps {
  readonly source?: WorkbenchCalendarSource | undefined
}

/** 把容器加载状态转换为展示组件使用的视图状态。 */
function toViewState(load: LoadState): WorkbenchCalendarViewState {
  if (load.kind !== 'ready') return { kind: load.kind }
  return { kind: 'ready', model: buildWorkbenchCalendarViewModel(load.snapshot) }
}

/**
 * 渲染工作台日程容器。
 * @param props - 可选数据源，缺省时使用宿主同源投影。
 * @returns 工作台日程容器元素。
 */
export function WorkbenchCalendar({ source }: WorkbenchCalendarProps = {}) {
  const [reloadToken, setReloadToken] = useState(0)
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })
  const [viewMode, setViewMode] = useState<WorkbenchCalendarViewMode>('calendar')
  const [monthAnchor, setMonthAnchor] = useState<string | undefined>(undefined)
  const [selectedKey, setSelectedKey] = useState<string | undefined>(undefined)
  const today = useMemo(() => calendarToday(), [])
  const todayIso = isoOf(today)

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveWorkbenchCalendarSource()
    setLoad({ kind: 'loading' })
    setSelectedKey(undefined)
    void runner.load(controller.signal).then((result) => {
      // 取消或身份/租户切换后返回的迟到响应一律丢弃，不覆盖当前页面。
      if (controller.signal.aborted || result.state === 'stale') return
      if (result.state === 'ready') {
        setLoad({ kind: 'ready', snapshot: result.snapshot })
        return
      }
      setLoad({ kind: result.state })
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] engineering calendar workbench source failed', error instanceof Error ? error.name : 'unknown error')
      setLoad({ kind: 'failure' })
    })
    return () => { controller.abort() }
  }, [source, reloadToken])

  const refresh = useCallback(() => { setReloadToken(value => value + 1) }, [])
  const state = useMemo(() => toViewState(load), [load])
  const model = state.kind === 'ready' ? state.model : undefined
  const monthKey = model === undefined
    ? todayIso.slice(0, 7)
    : (monthAnchor ?? defaultWorkbenchCalendarMonth(model, todayIso))
  const agenda = useMemo(
    () => model === undefined ? undefined : buildWorkbenchCalendarAgenda(model, monthKey, todayIso, selectedKey),
    [model, monthKey, todayIso, selectedKey],
  )
  const changeViewMode = useCallback((mode: WorkbenchCalendarViewMode) => { setViewMode(mode) }, [])
  const shiftMonth = useCallback((direction: 1 | -1) => {
    setMonthAnchor(shiftMonthKey(monthKey, direction))
    setSelectedKey(undefined)
  }, [monthKey])
  const showToday = useCallback(() => {
    setMonthAnchor(todayIso.slice(0, 7))
    setSelectedKey(undefined)
  }, [todayIso])
  const selectEntry = useCallback((key: string | undefined) => {
    setSelectedKey(current => current === key ? undefined : key)
  }, [])
  return (
    <WorkbenchCalendarView
      state={state}
      agenda={agenda}
      viewMode={viewMode}
      selectedKey={selectedKey}
      onViewModeChange={changeViewMode}
      onShiftMonth={shiftMonth}
      onToday={showToday}
      onSelectEntry={selectEntry}
      onRefresh={refresh}
    />
  )
}
