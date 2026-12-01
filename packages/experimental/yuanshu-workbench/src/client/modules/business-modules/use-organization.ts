/** 编排组织树及成员编辑删除，不渲染页面。 */
import { useCallback, useEffect, useState } from 'react'
import {
  deleteOrganizationMember,
  fetchOrganizationRoles,
  fetchOrganizationTree,
  updateOrganizationMember,
  updateOrganizationMemberRoles,
  updateOrganizationMemberStatus,
} from './organization-api.ts'
import type {
  MemberDraft,
  OrganizationMember,
  OrganizationRole,
  OrganizationTree,
} from './organization-model.ts'

/** 组织架构请求失败时展示的文案类别。 */
export type OrganizationRequestError = 'login' | 'denied' | 'failure'

/** 成员写操作结果类别：编辑成功、删除成功或失败原因。 */
export type OrganizationWriteState =
  | { readonly kind: 'saved' }
  | { readonly kind: 'deleted' }
  | { readonly kind: 'error'; readonly error: OrganizationRequestError }

function requestError(error: unknown): OrganizationRequestError {
  const status = error instanceof Error && 'status' in error ? error.status : undefined
  if (status === 401) return 'login'
  if (status === 403) return 'denied'
  return 'failure'
}

/** 加载含全量成员的部门树；仅在刷新时重新请求。 */
export function useOrganization() {
  const [tree, setTree] = useState<OrganizationTree>()
  const [treeError, setTreeError] = useState<OrganizationRequestError>()
  const [treeRetry, setTreeRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setTreeError(undefined)
    void fetchOrganizationTree(controller.signal, true).then((data) => {
      if (!controller.signal.aborted) setTree(data)
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setTreeError(requestError(reason))
    })
    return () => { controller.abort() }
  }, [treeRetry])

  return {
    tree,
    treeError,
    retryTree: () => { setTreeRetry(value => value + 1) },
  }
}

/** 编排成员编辑与删除弹窗；成功后由调用方刷新列表和部门树统计。 */
export function useOrganizationWrite(onChanged: () => void) {
  const [editing, setEditing] = useState<OrganizationMember>()
  const [deleting, setDeleting] = useState<OrganizationMember>()
  const [pending, setPending] = useState(false)
  const [outcome, setOutcome] = useState<OrganizationWriteState>()
  const [roles, setRoles] = useState<readonly OrganizationRole[]>()
  const [rolesError, setRolesError] = useState<OrganizationRequestError>()
  const [rolesRetry, setRolesRetry] = useState(0)

  // 打开编辑弹窗时加载角色列表；失败后可重试。
  useEffect(() => {
    if (editing === undefined) return
    const controller = new AbortController()
    void fetchOrganizationRoles(controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setRoles(data)
        setRolesError(undefined)
      }
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setRolesError(requestError(reason))
    })
    return () => { controller.abort() }
  }, [editing, rolesRetry])

  const startEdit = useCallback((member: OrganizationMember) => {
    setOutcome(undefined)
    setDeleting(undefined)
    setEditing(member)
  }, [])
  const startDelete = useCallback((member: OrganizationMember) => {
    setOutcome(undefined)
    setEditing(undefined)
    setDeleting(member)
  }, [])
  const close = useCallback(() => {
    if (pending) return
    setEditing(undefined)
    setDeleting(undefined)
  }, [pending])
  const dismissOutcome = useCallback(() => { setOutcome(undefined) }, [])
  const retryRoles = useCallback(() => {
    setRoles(undefined)
    setRolesError(undefined)
    setRolesRetry(value => value + 1)
  }, [])

  /** 比较两个角色 ID 集合是否一致（忽略顺序与重复）。 */
  const sameRoleIDs = (left: readonly number[], right: readonly number[]): boolean => {
    if (left.length !== new Set(right).size) return false
    const current = new Set(right)
    return left.every(id => current.has(id))
  }

  const save = useCallback((member: OrganizationMember, draft: MemberDraft) => {
    if (pending) return
    const controller = new AbortController()
    setPending(true)
    setOutcome(undefined)
    void (async () => {
      try {
        await updateOrganizationMember(member.id, draft, controller.signal)
        if (draft.status !== member.status) {
          await updateOrganizationMemberStatus(member.id, draft.status, controller.signal)
        }
        if (!sameRoleIDs(draft.roleIds, member.roleIds)) {
          await updateOrganizationMemberRoles(member.id, draft.roleIds, controller.signal)
        }
        if (!controller.signal.aborted) {
          setEditing(undefined)
          setOutcome({ kind: 'saved' })
          onChanged()
        }
      } catch (reason: unknown) {
        if (!controller.signal.aborted) setOutcome({ kind: 'error', error: requestError(reason) })
      } finally {
        if (!controller.signal.aborted) setPending(false)
      }
    })()
  }, [onChanged, pending])

  const remove = useCallback((member: OrganizationMember) => {
    if (pending) return
    const controller = new AbortController()
    setPending(true)
    setOutcome(undefined)
    void deleteOrganizationMember(member.id, controller.signal).then(() => {
      setDeleting(undefined)
      setOutcome({ kind: 'deleted' })
      onChanged()
    }).catch((reason: unknown) => {
      setOutcome({ kind: 'error', error: requestError(reason) })
    }).finally(() => {
      setPending(false)
    })
  }, [onChanged, pending])

  return {
    editing, deleting, pending, outcome, roles, rolesError,
    startEdit, startDelete, close, save, remove, dismissOutcome, retryRoles,
  }
}
