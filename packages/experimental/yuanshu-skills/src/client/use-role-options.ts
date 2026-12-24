/** 读取插件角色授权可选角色列表。 */
import { useCallback, useEffect, useState } from 'react'
import type { RoleOption } from './plugin-model.ts'
import { listRoleOptions } from './plugin-source.ts'

/** 角色选项加载状态。 */
export interface RoleOptionsState {
  readonly roles: readonly RoleOption[]
  readonly loading: boolean
  readonly failed: boolean
  /** 重新加载角色列表。 */
  readonly reload: () => void
}

/**
 * 按需加载目标租户的角色下拉选项，租户变化或卸载时取消未完成请求。
 * @param enabled - 是否开始加载。
 * @param tenantId - 目标租户标识，留空时使用当前活跃租户。
 * @returns 角色选项与加载状态。
 */
export function useRoleOptions(enabled: boolean, tenantId: string): RoleOptionsState {
  const [roles, setRoles] = useState<readonly RoleOption[]>([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    setRoles([])
    setLoading(true)
    setFailed(false)
    listRoleOptions(tenantId, AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)])).then((options) => {
      if (controller.signal.aborted) return
      setRoles(options)
      setLoading(false)
    }).catch(() => {
      if (controller.signal.aborted) return
      setFailed(true)
      setLoading(false)
    })
    return () => { controller.abort() }
  }, [attempt, enabled, tenantId])
  const reload = useCallback(() => { setAttempt(value => value + 1) }, [])
  return { roles, loading: enabled && loading, failed, reload }
}
