/**
 * 组织架构数据层：通过宿主同源只读代理读取部门树、成员分页与直属人数统计。
 *
 * 本模块是唯一知道组织查询路径、鉴权头与 localStorage 的位置，不依赖 React，
 * 不包含展示文案；不提供成员编辑、启停、角色分配或删除等写请求。
 */
import type { LoadResult } from './model.ts'
import type {
  OrganizationMemberQuery,
  OrganizationSource,
  RawDepartment,
  RawMemberPage,
  RawOrganizationMember,
} from './organization-model.ts'
import { parseDepartmentTree, parseMemberPage } from './organization-parse.ts'
import {
  isAuthCurrent, readAuth, readSource, resolveSourceDeps, type AuthContext, type SourceFetch, type SourceOptions,
} from './source-shared.ts'

/** 宿主组织只读代理路径。 */
const ROUTES = {
  departments: '/yuanshu-workbench/organization/departments/tree',
  users: '/yuanshu-workbench/organization/users',
} as const

/** 直属人数统计每次读取的分页大小与最大页数；超过上限视为统计不完整。 */
const COUNT_PAGE_SIZE = 200
const COUNT_PAGE_LIMIT = 50

/** 构造成员列表查询路径，关键词为空时不附带 keyword 参数。 */
function membersUrl(query: Pick<OrganizationMemberQuery, 'page' | 'pageSize' | 'keyword'>): string {
  const params = new URLSearchParams({
    page: String(query.page),
    page_size: String(query.pageSize),
  })
  const keyword = query.keyword.trim()
  if (keyword !== '') params.set('keyword', keyword)
  return `${ROUTES.users}?${params.toString()}`
}

/** 收集选中部门及其全部下级部门标识；云端用户列表不支持部门筛选，本地过滤后分页。 */
function collectDepartmentScope(nodes: readonly RawDepartment[], rootId: number): ReadonlySet<number> {
  const scope = new Set<number>()
  const walk = (items: readonly RawDepartment[], inside: boolean): void => {
    for (const item of items) {
      const matched = inside || item.id === rootId
      if (matched) scope.add(item.id)
      walk(item.children, matched)
    }
  }
  walk(nodes, false)
  return scope
}

/** 按页读取全部成员，供选中部门时本地过滤与分页。 */
async function loadAllMembers(
  keyword: string,
  signal: AbortSignal,
  auth: AuthContext,
  storage: Pick<Storage, 'getItem'> | undefined,
  fetchImpl: SourceFetch,
): Promise<LoadResult<readonly RawOrganizationMember[]>> {
  const first = await readSource(
    fetchImpl,
    membersUrl({ page: 1, pageSize: COUNT_PAGE_SIZE, keyword }),
    auth.headers,
    signal,
    storage,
    auth,
    parseMemberPage,
  )
  if (first.state !== 'ready') return first
  const members = [...first.data.list]
  const pages = Math.ceil(first.data.total / COUNT_PAGE_SIZE)
  if (pages > COUNT_PAGE_LIMIT) return { state: 'failure' }
  for (let page = 2; page <= pages; page += 4) {
    const batch = await Promise.all(Array.from(
      { length: Math.min(4, pages - page + 1) },
      (_, index) => readSource(
        fetchImpl,
        membersUrl({ page: page + index, pageSize: COUNT_PAGE_SIZE, keyword }),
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
  return { state: 'ready', data: members }
}

/**
 * 创建组织架构线上数据源；所有方法都校验登录身份，不发送写请求。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 组织架构只读数据源。
 */
export function createLiveOrganizationSource(options: SourceOptions = {}): OrganizationSource {
  const { fetchImpl, storage } = resolveSourceDeps(options)
  const read = <T>(
    url: string,
    signal: AbortSignal,
    auth: NonNullable<ReturnType<typeof readAuth>>,
    parse: (body: unknown) => T | undefined,
  ): Promise<LoadResult<T>> => readSource(fetchImpl, url, auth.headers, signal, storage, auth, parse)

  return {
    async loadDepartments(signal: AbortSignal): Promise<LoadResult<readonly RawDepartment[]>> {
      const auth = readAuth(storage)
      if (auth === undefined) return { state: 'denied' }
      return read(ROUTES.departments, signal, auth, parseDepartmentTree)
    },

    async loadMembers(query: OrganizationMemberQuery, signal: AbortSignal): Promise<LoadResult<RawMemberPage>> {
      const auth = readAuth(storage)
      if (auth === undefined) return { state: 'denied' }
      if (query.departmentId === undefined) return read(membersUrl(query), signal, auth, parseMemberPage)
      const tree = await read(ROUTES.departments, signal, auth, parseDepartmentTree)
      if (tree.state !== 'ready') return tree
      const scope = collectDepartmentScope(tree.data, query.departmentId)
      const all = await loadAllMembers(query.keyword, signal, auth, storage, fetchImpl)
      if (all.state !== 'ready') return all
      const matched = all.data.filter(member => member.departmentId !== undefined && scope.has(member.departmentId))
      const start = Math.max(0, query.page - 1) * query.pageSize
      return {
        state: 'ready',
        data: {
          list: matched.slice(start, start + query.pageSize),
          page: query.page,
          pageSize: query.pageSize,
          total: matched.length,
        },
      }
    },

    async loadMemberCounts(signal: AbortSignal): Promise<LoadResult<ReadonlyMap<number, number>>> {
      const auth = readAuth(storage)
      if (auth === undefined) return { state: 'denied' }
      const counts = new Map<number, number>()
      for (let page = 1; page <= COUNT_PAGE_LIMIT; page += 1) {
        const result = await read(
          `${ROUTES.users}?page=${String(page)}&page_size=${String(COUNT_PAGE_SIZE)}`,
          signal,
          auth,
          parseMemberPage,
        )
        if (result.state !== 'ready') return result
        for (const member of result.data.list) {
          const departmentId = member.departmentId
          if (departmentId !== undefined && departmentId > 0) {
            counts.set(departmentId, (counts.get(departmentId) ?? 0) + 1)
          }
        }
        if (result.data.list.length === 0 || page * COUNT_PAGE_SIZE >= result.data.total) {
          if (!isAuthCurrent(storage, auth)) return { state: 'denied' }
          return { state: 'ready', data: counts }
        }
        if (page === COUNT_PAGE_LIMIT) return { state: 'failure' }
      }
      return { state: 'failure' }
    },
  }
}
