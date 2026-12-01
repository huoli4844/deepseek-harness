/** 在个人资料打开时读取权限。展示逻辑由资料页处理。 */
import { useEffect, useState } from 'react'
import {
  createProfilePermissionsRequest, summarizePermissions,
  type PermissionNode, type PermissionStats,
} from './profile-permissions-source.ts'
import { ProfileScreen, type IdentityT } from './components/ProfileScreen.tsx'
import type { IdentityViewModel } from './model.ts'
import { filterProfilePermissions } from './profile-permissions-viewmodel.ts'

/** 将当前登录用户的有效权限交给资料页。 */
export function ProfileContainer({ model, t }: { readonly model: IdentityViewModel; readonly t: IdentityT }) {
  const [permissions, setPermissions] = useState<readonly PermissionNode[] | null | undefined>()
  const [stats, setStats] = useState<PermissionStats | undefined>()
  const [query, setQuery] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const request = createProfilePermissionsRequest()
    const onStorage = () => {
      if (!request.isCurrent()) {
        controller.abort()
        setPermissions(null)
        setStats(undefined)
      }
    }
    window.addEventListener('storage', onStorage)
    void request.load(AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]))
      .catch(() => null)
      .then((result) => {
        if (controller.signal.aborted || !request.isCurrent()) {
          setPermissions(null)
          return
        }
        if (result === null) {
          setPermissions(null)
          setStats(undefined)
          return
        }
        setPermissions(result.nodes)
        // 降级清单没有父级分组与目录全集：父/子为 0 与叶子数，未获取不可统计（界面显示占位）。
        setStats(result.degraded
          ? { ...summarizePermissions(result.nodes), notGranted: undefined }
          : summarizePermissions(result.nodes))
      })
    return () => {
      controller.abort()
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  const search = permissions?.length ? {
    query, onQueryChange: setQuery, matches: filterProfilePermissions(permissions, query),
  } : undefined
  return <ProfileScreen model={model} t={t} permissions={permissions} permissionSearch={search} permissionStats={stats} />
}
