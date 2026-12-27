/** 人力工作台首页数据加载 hook：并行读取待办与节点日历所需的可见单据，单个资源失败不阻塞其他队列。 */
import { useCallback, useEffect, useState } from 'react'
import { fetchAllHrRecords } from './hr-derived-source.ts'
import type { HrHomeTodoStatus } from './home-todos-viewmodel.ts'
import type { HrRecordRow } from './hr-resource-model.ts'

/** 首页今日待办与节点日历共用的资源集合。 */
export const HR_HOME_TODO_RESOURCES = [
  'offboardings', 'offboarding-tasks', 'contracts', 'probation-reviews', 'interviews', 'offers',
  'payroll-variance-tasks', 'onboarding-tasks',
] as const

/** 各资源加载状态映射。 */
export type HrHomeTodoStatusMap = Readonly<Record<string, HrHomeTodoStatus>>

function initialStatuses(): Record<string, HrHomeTodoStatus> {
  return Object.fromEntries(HR_HOME_TODO_RESOURCES.map(resource => [resource, 'loading' as const]))
}

/**
 * 读取首页需要的全部单据记录并返回行数据、状态与重试方法。
 * @returns 单据记录、各资源状态、是否仍在加载与重试回调。
 */
export function useHrHomeRows(): {
  readonly rows: Readonly<Record<string, readonly HrRecordRow[]>>
  readonly statuses: HrHomeTodoStatusMap
  readonly pending: boolean
  readonly loaded: number
  readonly retry: () => void
} {
  const [rows, setRows] = useState<Readonly<Record<string, readonly HrRecordRow[]>>>({})
  const [statuses, setStatuses] = useState<HrHomeTodoStatusMap>(initialStatuses)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setRows({})
    setStatuses(initialStatuses())
    for (const resource of HR_HOME_TODO_RESOURCES) {
      void fetchAllHrRecords(resource, controller.signal).then((records) => {
        if (controller.signal.aborted) return
        setRows(previous => ({ ...previous, [resource]: records }))
        setStatuses(previous => ({ ...previous, [resource]: 'ready' }))
      }).catch(() => {
        if (!controller.signal.aborted) setStatuses(previous => ({ ...previous, [resource]: 'failure' }))
      })
    }
    return () => { controller.abort() }
  }, [attempt])
  const retry = useCallback(() => { setAttempt(value => value + 1) }, [])
  const pending = HR_HOME_TODO_RESOURCES.some(resource => (statuses[resource] ?? 'loading') === 'loading')
  const loaded = HR_HOME_TODO_RESOURCES.filter(resource => statuses[resource] === 'ready').length
  return { rows, statuses, pending, loaded, retry }
}
