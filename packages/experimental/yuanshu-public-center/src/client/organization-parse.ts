/**
 * 组织架构响应解析：部门树与成员分页。
 *
 * 只做字段校验与结构归一，不生成展示文案，也不把非法响应伪装成成功。
 */
import type { RawDepartment, RawMemberPage, RawOrganizationMember } from './organization-model.ts'
import { nonNegativeInteger, positiveInteger, record, responseData, text } from './parse-utils.ts'

/** 部门树最大递归深度，防止异常响应导致无限递归。 */
const MAX_DEPARTMENT_DEPTH = 16

/** 解析单个部门节点；无效节点返回 undefined。 */
function parseDepartment(entry: unknown, depth: number): RawDepartment | undefined {
  if (depth > MAX_DEPARTMENT_DEPTH) return undefined
  const row = record(entry)
  if (row === undefined) return undefined
  const id = positiveInteger(row.id)
  if (id === undefined) return undefined
  const children: RawDepartment[] = []
  if (Array.isArray(row.children)) {
    for (const child of row.children) {
      const parsed = parseDepartment(child, depth + 1)
      if (parsed !== undefined) children.push(parsed)
    }
  }
  const node: {
    id: number
    name: string
    parentId: number
    leader?: string
    status?: number
    totalMembers?: number
    children: readonly RawDepartment[]
  } = {
    id,
    name: text(row.name) ?? '',
    parentId: nonNegativeInteger(row.parent_id) ?? 0,
    children,
  }
  const leader = text(row.leader)
  if (leader !== undefined) node.leader = leader
  const status = nonNegativeInteger(row.status)
  if (status !== undefined) node.status = status
  const totalMembers = nonNegativeInteger(row.total_members)
  if (totalMembers !== undefined) node.totalMembers = totalMembers
  return node
}

/**
 * 解析部门树响应；兼容 data 直接为数组或 `{ departments }` 两种形态。
 * @param body - 已解析的 JSON 响应体。
 * @returns 部门树列表，响应缺少部门数组时返回 undefined。
 */
export function parseDepartmentTree(body: unknown): readonly RawDepartment[] | undefined {
  const data = responseData(body)
  let entries: readonly unknown[] | undefined
  if (Array.isArray(data)) entries = data
  else {
    const departments = record(data)?.departments
    if (Array.isArray(departments)) entries = departments
  }
  if (entries === undefined) return undefined
  const nodes: RawDepartment[] = []
  for (const entry of entries) {
    const node = parseDepartment(entry, 0)
    if (node !== undefined) nodes.push(node)
  }
  return nodes
}

/** 解析角色名称列表；优先使用有效角色，兼容对象与字符串条目。 */
function parseRoleNames(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return []
  const names: string[] = []
  for (const entry of value) {
    const row = record(entry)
    const name = typeof entry === 'string'
      ? text(entry)
      : text(row?.role_name) ?? text(row?.name)
    if (name !== undefined) names.push(name)
  }
  return names
}

/** 解析单个成员条目；缺少合法标识时返回 undefined。 */
function parseMember(entry: unknown): RawOrganizationMember | undefined {
  const row = record(entry)
  if (row === undefined) return undefined
  const id = positiveInteger(row.id)
  if (id === undefined) return undefined
  const effective = parseRoleNames(row.effective_roles)
  const roles = effective.length > 0 ? effective : parseRoleNames(row.roles)
  const member: {
    id: number
    username?: string
    nickname?: string
    departmentId?: number
    status?: number
    roles: readonly string[]
    email?: string
    phone?: string
    tenantUsername?: string
    createdAt?: string
    updatedAt?: string
  } = { id, roles }
  const username = text(row.username)
  if (username !== undefined) member.username = username
  const nickname = text(row.nickname)
  if (nickname !== undefined) member.nickname = nickname
  const email = text(row.email)
  if (email !== undefined) member.email = email
  const phone = text(row.phone)
  if (phone !== undefined) member.phone = phone
  const tenantUsername = text(row.tenant_username)
  if (tenantUsername !== undefined) member.tenantUsername = tenantUsername
  const createdAt = text(row.created_at)
  if (createdAt !== undefined) member.createdAt = createdAt
  const updatedAt = text(row.updated_at)
  if (updatedAt !== undefined) member.updatedAt = updatedAt
  const departmentId = nonNegativeInteger(row.department_id)
  if (departmentId !== undefined) member.departmentId = departmentId
  const status = nonNegativeInteger(row.status)
  if (status !== undefined) member.status = status
  return member
}

/**
 * 解析成员分页响应 `{ data: { list, page, page_size, total } }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 成员分页，缺少 list 数组或 total 时返回 undefined。
 */
export function parseMemberPage(body: unknown): RawMemberPage | undefined {
  const data = record(responseData(body))
  if (data === undefined || !Array.isArray(data.list)) return undefined
  const total = nonNegativeInteger(data.total)
  if (total === undefined) return undefined
  const list: RawOrganizationMember[] = []
  for (const entry of data.list) {
    const member = parseMember(entry)
    if (member !== undefined) list.push(member)
  }
  const page = positiveInteger(data.page) ?? 1
  const pageSize = positiveInteger(data.page_size) ?? 10
  return { list, page, pageSize, total }
}
