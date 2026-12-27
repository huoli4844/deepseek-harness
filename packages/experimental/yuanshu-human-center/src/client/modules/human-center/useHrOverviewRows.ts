/** 人力业务域运行总览数据加载 hook：资源独立读取，单个资源失败或受限不影响其他部分。 */
import { useCallback, useEffect, useState } from 'react'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { fetchAllHrRecords } from './hr-derived-source.ts'
import type { HrOverviewPart } from './hr-resource-model.ts'

function loadingParts(resources: readonly string[]): Readonly<Record<string, HrOverviewPart>> {
  return Object.fromEntries(resources.map(resource => [resource, { state: 'loading' } as const]))
}

/**
 * 按资源并发读取全部记录并分别记录加载、权限与失败状态。
 * @param resources - 需要读取的人力资源标识，调用方需保持引用稳定。
 * @returns 各资源数据块、整体加载状态与重试方法。
 */
export function useHrOverviewRows(resources: readonly string[]): {
  readonly parts: Readonly<Record<string, HrOverviewPart>>
  readonly loading: boolean
  readonly reload: () => void
} {
  const [parts, setParts] = useState<Readonly<Record<string, HrOverviewPart>>>(() => loadingParts(resources))
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    for (const resource of resources) {
      void fetchAllHrRecords(resource, controller.signal).then((rows) => {
        if (!controller.signal.aborted) setParts(previous => ({ ...previous, [resource]: { state: 'ready', rows } }))
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return
        const denied = error instanceof BusinessReadError && (error.status === 401 || error.status === 403)
        setParts(previous => ({ ...previous, [resource]: { state: denied ? 'denied' : 'failure' } }))
      })
    }
    return () => { controller.abort() }
  }, [resources, attempt])
  const reload = useCallback(() => { setAttempt(value => value + 1) }, [])
  const loading = Object.values(parts).some(part => part.state === 'loading')
  return { parts, loading, reload }
}

/**
 * 将多资源数据块状态归并为专题视图状态；仅全部不可用时判为权限受限或失败，部分不可用仍展示可用内容。
 * @param parts - 各资源数据块状态。
 * @param loading - 是否仍在读取。
 * @returns 专题视图状态。
 */
export function overviewDerivedState(parts: Readonly<Record<string, HrOverviewPart>>,
  loading: boolean): 'loading' | 'ready' | 'denied' | 'failure' {
  if (loading) return 'loading'
  const states = Object.values(parts).map(part => part.state)
  if (states.every(state => state === 'denied')) return 'denied'
  if (states.every(state => state === 'denied' || state === 'failure')) {
    return states.some(state => state === 'failure') ? 'failure' : 'denied'
  }
  return 'ready'
}

/**
 * 生成不可用资源数据块的提示文本；加载中或全部就绪时返回 undefined。
 * @param parts - 各资源数据块状态。
 * @param labels - 资源标识到中文名称的映射。
 * @param prefix - 提示前缀。
 * @returns 面向用户的不可用提示或空值。
 */
export function overviewPartNotice(parts: Readonly<Record<string, HrOverviewPart>>,
  labels: Readonly<Record<string, string>>, prefix: string): string | undefined {
  const unavailable = Object.entries(parts).flatMap(([resource, part]) => {
    if (part.state !== 'denied' && part.state !== 'failure') return []
    return [`${labels[resource] ?? resource}${part.state === 'denied' ? '权限受限' : '读取失败'}`]
  })
  return unavailable.length === 0 ? undefined : `${prefix}：${unavailable.join('、')}。`
}
