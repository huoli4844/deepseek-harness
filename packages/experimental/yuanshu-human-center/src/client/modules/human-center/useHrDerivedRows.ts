/** 人力专题视图数据加载 hook：并发读取多个资源，并统一暴露加载、权限与失败状态。 */
import { useCallback, useEffect, useState } from 'react'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { fetchAllHrRecords } from './hr-derived-source.ts'
import type { HrRecordRow } from './hr-resource-model.ts'

/** 专题视图的加载状态。 */
export type HrDerivedState = 'loading' | 'ready' | 'denied' | 'failure'

/**
 * 读取专题视图所需的全部单据；任一资源权限不足或读取失败时整体标为受限或失败。
 * @param resources - 该视图依赖的人力资源标识；调用方需保持引用稳定。
 * @returns 当前状态、按资源归集的记录与重试方法。
 */
export function useHrDerivedRows(resources: readonly string[]): {
  readonly state: HrDerivedState
  readonly rows: Readonly<Record<string, readonly HrRecordRow[]>>
  readonly reload: () => void
} {
  const [state, setState] = useState<HrDerivedState>('loading')
  const [rows, setRows] = useState<Readonly<Record<string, readonly HrRecordRow[]>>>({})
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    void Promise.all(resources.map(async resource => [resource, await fetchAllHrRecords(resource, controller.signal)] as const))
      .then((entries) => {
        if (controller.signal.aborted) return
        setRows(Object.fromEntries(entries))
        setState('ready')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setRows({})
        setState(error instanceof BusinessReadError && (error.status === 401 || error.status === 403) ? 'denied' : 'failure')
      })
    return () => { controller.abort() }
  }, [resources, attempt])
  const reload = useCallback(() => { setAttempt(value => value + 1) }, [])
  return { state, rows, reload }
}
