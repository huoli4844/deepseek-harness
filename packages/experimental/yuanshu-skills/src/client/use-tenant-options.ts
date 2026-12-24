/** 读取插件所属租户下拉选项。 */
import { useCallback, useEffect, useState } from 'react'
import type { TenantOption } from './plugin-model.ts'
import { listTenantOptions } from './plugin-source.ts'

/** 租户选项加载状态。 */
export interface TenantOptionsState {
  readonly tenants: readonly TenantOption[]
  readonly loading: boolean
  readonly failed: boolean
  /** 重新加载租户列表。 */
  readonly reload: () => void
}

/**
 * 按需加载租户下拉选项，卸载或禁用时取消未完成请求。
 * @param enabled - 是否开始加载。
 * @returns 租户选项与加载状态。
 */
export function useTenantOptions(enabled: boolean): TenantOptionsState {
  const [tenants, setTenants] = useState<readonly TenantOption[]>([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    setLoading(true)
    setFailed(false)
    listTenantOptions(AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)])).then((options) => {
      if (controller.signal.aborted) return
      setTenants(options)
      setLoading(false)
    }).catch(() => {
      if (controller.signal.aborted) return
      setFailed(true)
      setLoading(false)
    })
    return () => { controller.abort() }
  }, [attempt, enabled])
  const reload = useCallback(() => { setAttempt(value => value + 1) }, [])
  return { tenants, loading: enabled && loading, failed, reload }
}
