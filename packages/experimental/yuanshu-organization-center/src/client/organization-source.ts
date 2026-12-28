/**
 * 组织架构数据层：通过宿主同源只读代理读取部门树与完整成员目录。
 *
 * 本模块是唯一知道组织查询路径、鉴权头与 localStorage 的位置，不依赖 React，
 * 不包含展示文案；不提供成员编辑、启停、角色分配或删除等写请求。
 */
import type { LoadResult } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type {
  OrganizationSource,
  RawDepartment,
  RawOrganizationMember,
} from './organization-model.ts'
import { parseDepartmentTree, parseMemberPage } from './organization-parse.ts'
import {
  isAuthCurrent, readAuth, readSource, resolveSourceDeps, type AuthContext, type SourceFetch, type SourceOptions,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 宿主组织只读代理路径。 */
const ROUTES = {
  departments: '/yuanshu-workbench/organization/departments/tree',
  users: '/yuanshu-workbench/organization/users',
} as const

/** 完整成员目录每次读取的分页大小与最大页数；超过上限视为目录不完整。 */
const DIRECTORY_PAGE_SIZE = 200
const DIRECTORY_PAGE_LIMIT = 50

/** 构造成员目录分页查询路径。 */
function membersUrl(page: number): string {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(DIRECTORY_PAGE_SIZE),
  })
  return `${ROUTES.users}?${params.toString()}`
}

/** 按页读取全部成员，供组织树与人员属性展示。 */
async function loadAllMembers(
  signal: AbortSignal,
  auth: AuthContext,
  storage: Pick<Storage, 'getItem'> | undefined,
  fetchImpl: SourceFetch,
): Promise<LoadResult<readonly RawOrganizationMember[]>> {
  const first = await readSource(
    fetchImpl,
    membersUrl(1),
    auth.headers,
    signal,
    storage,
    auth,
    parseMemberPage,
  )
  if (first.state !== 'ready') return first
  const members = [...first.data.list]
  const pages = Math.ceil(first.data.total / DIRECTORY_PAGE_SIZE)
  if (pages > DIRECTORY_PAGE_LIMIT) return { state: 'failure' }
  for (let page = 2; page <= pages; page += 4) {
    const batch = await Promise.all(Array.from(
      { length: Math.min(4, pages - page + 1) },
      (_, index) => readSource(
        fetchImpl,
        membersUrl(page + index),
        auth.headers,
        signal,
        storage,
        auth,
        parseMemberPage,
      ),
    ))
    for (const result of batch) {
      if (result.state !== 'ready') return result
      members.push(...result.data.list)
    }
  }
  if (!isAuthCurrent(storage, auth)) return { state: 'denied' }
  return { state: 'ready', data: members }
}

/**
 * 创建组织架构线上数据源；所有方法都校验登录身份，不发送写请求。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 组织架构只读数据源。
 */
export function createLiveOrganizationSource(options: SourceOptions = {}): OrganizationSource {
  const { fetchImpl, storage } = resolveSourceDeps(options)
  return {
    async loadDepartments(signal: AbortSignal): Promise<LoadResult<readonly RawDepartment[]>> {
      const auth = readAuth(storage)
      if (auth === undefined) return { state: 'denied' }
      return readSource(fetchImpl, ROUTES.departments, auth.headers, signal, storage, auth, parseDepartmentTree)
    },

    async loadDirectory(signal: AbortSignal): Promise<LoadResult<readonly RawOrganizationMember[]>> {
      const auth = readAuth(storage)
      if (auth === undefined) return { state: 'denied' }
      const result = await loadAllMembers(signal, auth, storage, fetchImpl)
      if (result.state !== 'ready') return result
      return result
    },
  }
}
