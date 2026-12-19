/**
 * 个人中心响应解析：当前用户、工作台档案、岗位目录、任职记录与员工权限。
 *
 * 只做字段校验与结构归一，不生成展示文案，也不把非法响应伪装成成功。
 */
import type {
  RawEmployeeAccess,
  RawEmployeeRole,
  RawIdentityMe,
  RawIdentityProfile,
  RawIdentityRole,
  RawPositionAssignment,
  RawPositionDefinition,
} from './profile-model.ts'
import { nonNegativeInteger, positiveInteger, record, responseData, text } from './parse-utils.ts'

/** 读取可能为字符串或嵌套对象的展示字段；嵌套对象按 name/title/code 顺序展平。 */
function flattenField(value: unknown): string | undefined {
  const direct = text(value)
  if (direct !== undefined) return direct
  const nested = record(value)
  return text(nested?.name) ?? text(nested?.title) ?? text(nested?.code)
}

/** 解析单个角色条目；缺少名称时忽略。 */
function parseRole(entry: unknown): RawIdentityRole | undefined {
  const row = record(entry)
  if (row === undefined) return undefined
  const name = text(row.name) ?? text(row.code)
  if (name === undefined) return undefined
  const id = positiveInteger(row.id)
  const code = text(row.code)
  return {
    name,
    ...(id === undefined ? {} : { id }),
    ...(code === undefined ? {} : { code }),
  }
}

/**
 * 解析 `/yuanshu-workbench/identity/me` 当前用户快照。
 * @param body - 已解析的 JSON 响应体。
 * @returns 当前用户快照，缺少合法用户标识时返回 undefined。
 */
export function parseIdentityMe(body: unknown): RawIdentityMe | undefined {
  const data = record(responseData(body))
  if (data === undefined) return undefined
  const id = positiveInteger(data.id)
  if (id === undefined) return undefined
  const roles: RawIdentityRole[] = []
  if (Array.isArray(data.roles)) {
    for (const entry of data.roles) {
      const role = parseRole(entry)
      if (role !== undefined) roles.push(role)
    }
  }
  const me: {
    id: number
    roles: readonly RawIdentityRole[]
    username?: string
    nickname?: string
    email?: string
    phone?: string
    createdAt?: string
  } = { id, roles }
  const username = text(data.username)
  if (username !== undefined) me.username = username
  const nickname = text(data.nickname)
  if (nickname !== undefined) me.nickname = nickname
  const email = text(data.email)
  if (email !== undefined) me.email = email
  const phone = text(data.phone)
  if (phone !== undefined) me.phone = phone
  const createdAt = text(data.created_at)
  if (createdAt !== undefined) me.createdAt = createdAt
  return me
}

/** 解析生效岗位角色名称。 */
function parseProfileRoles(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return []
  const names: string[] = []
  for (const entry of value) {
    const row = record(entry)
    const name = typeof entry === 'string' ? text(entry) : text(row?.name) ?? text(row?.code)
    if (name !== undefined) names.push(name)
  }
  return names
}

/**
 * 解析 `/yuanshu-workbench/identity/profile` 工作台档案。
 * @param body - 已解析的 JSON 响应体。
 * @returns 归一后的档案快照，缺少业务数据时返回 undefined。
 */
export function parseIdentityProfile(body: unknown): RawIdentityProfile | undefined {
  const data = record(responseData(body))
  if (data === undefined) return undefined
  const supervisor = text(data.supervisor) ?? text(data.supervisor_name) ?? text(data.supervisorName) ?? text(data.leader)
  const workbench = record(data.workbench)
  const profile: {
    department?: string
    position?: string
    employeeNo?: string
    supervisor?: string
    email?: string
    phone?: string
    tenant?: string
    workbenchName?: string
    roleNames: readonly string[]
  } = { roleNames: parseProfileRoles(data.active_roles) }
  const department = flattenField(data.department)
  if (department !== undefined) profile.department = department
  const position = flattenField(data.position)
  if (position !== undefined) profile.position = position
  const employeeNo = text(data.employee_no) ?? text(data.employeeNo)
  if (employeeNo !== undefined) profile.employeeNo = employeeNo
  if (supervisor !== undefined) profile.supervisor = supervisor
  const email = text(data.email)
  if (email !== undefined) profile.email = email
  const phone = text(data.phone)
  if (phone !== undefined) profile.phone = phone
  const tenant = flattenField(data.tenant) ?? text(record(data.tenant)?.tenant_name)
  if (tenant !== undefined) profile.tenant = tenant
  const workbenchName = flattenField(data.workbench) ?? text(workbench?.name)
  if (workbenchName !== undefined) profile.workbenchName = workbenchName
  return profile
}

/** 从响应中取出列表数组；兼容直接数组与 `{ list | items }` 包装。 */
function listValue(value: unknown): readonly unknown[] | undefined {
  if (Array.isArray(value)) return value.map((item: unknown) => item)
  const row = record(value)
  if (row === undefined) return undefined
  if (Array.isArray(row.list)) return row.list.map((item: unknown) => item)
  if (Array.isArray(row.items)) return row.items.map((item: unknown) => item)
  return undefined
}

/**
 * 解析岗位目录 `/yuanshu-workbench/identity/positions`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 岗位目录列表，响应缺少列表数组时返回 undefined。
 */
export function parsePositionDefinitions(body: unknown): readonly RawPositionDefinition[] | undefined {
  const rows = listValue(responseData(body))
  if (rows === undefined) return undefined
  const definitions: RawPositionDefinition[] = []
  for (const entry of rows) {
    const row = record(entry)
    if (row === undefined) continue
    const id = positiveInteger(row.id)
    if (id === undefined) continue
    const name = text(row.name) ?? text(row.title)
    const description = text(row.description)
    definitions.push({
      id,
      ...(name === undefined ? {} : { name }),
      ...(description === undefined ? {} : { description }),
    })
  }
  return definitions
}

/**
 * 解析用户任职记录 `/yuanshu-workbench/user-positions?user_id=`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 任职记录列表，响应缺少列表数组时返回 undefined。
 */
export function parsePositionAssignments(body: unknown): readonly RawPositionAssignment[] | undefined {
  const rows = listValue(responseData(body))
  if (rows === undefined) return undefined
  const assignments: RawPositionAssignment[] = []
  for (const entry of rows) {
    const row = record(entry)
    if (row === undefined) continue
    const id = positiveInteger(row.id)
    if (id === undefined) continue
    const position = record(row.position)
    const positionId = positiveInteger(row.position_id ?? position?.id)
    const positionName = text(row.position_name) ?? text(position?.name)
    if (positionId === undefined && positionName === undefined) continue
    const assignment: {
      id: number
      userId?: number
      positionId?: number
      positionName?: string
      positionDescription?: string
      status?: number
      level?: string
      category?: string
      roleInProject?: string
      startDate?: string
      endDate?: string
      isPrimary: boolean
    } = { id, isPrimary: row.is_primary === true }
    const userId = positiveInteger(row.user_id ?? row.userId ?? row.employee_id)
    if (userId !== undefined) assignment.userId = userId
    if (positionId !== undefined) assignment.positionId = positionId
    if (positionName !== undefined) assignment.positionName = positionName
    const description = text(row.position_description) ?? text(position?.description)
    if (description !== undefined) assignment.positionDescription = description
    const status = nonNegativeInteger(row.status)
    if (status !== undefined) assignment.status = status
    const level = text(row.level) ?? text(row.position_level) ?? text(position?.level)
    if (level !== undefined) assignment.level = level
    const category = text(row.position_category) ?? text(row.category) ?? text(position?.category)
    if (category !== undefined) assignment.category = category
    const roleInProject = text(row.role_in_project)
    if (roleInProject !== undefined) assignment.roleInProject = roleInProject
    const startDate = text(row.effective_from) ?? text(row.start_date)
    if (startDate !== undefined) assignment.startDate = startDate
    const endDate = text(row.effective_to) ?? text(row.end_date)
    if (endDate !== undefined) assignment.endDate = endDate
    assignments.push(assignment)
  }
  return assignments
}

/** 解析权限接口返回的角色列表；null 或缺失视为后台未提供。 */
function parseAccessRoles(value: unknown): readonly RawEmployeeRole[] | null | undefined {
  if (value === null || value === undefined) return null
  if (!Array.isArray(value)) return undefined
  const roles: RawEmployeeRole[] = []
  for (const entry of value) {
    const row = record(entry)
    if (row === undefined) return undefined
    const id = positiveInteger(row.id)
    const name = text(row.name)
    if (id === undefined || name === undefined) return undefined
    roles.push({ id, name, code: text(row.code) ?? '' })
  }
  return roles
}

/** 解析权限编码列表；null 或缺失视为后台未提供。 */
function parsePermissions(value: unknown): readonly string[] | null | undefined {
  if (value === null || value === undefined) return null
  if (!Array.isArray(value)) return undefined
  const codes: string[] = []
  for (const entry of value) {
    const code = text(entry)
    if (code === undefined) return undefined
    codes.push(code)
  }
  return codes
}

/**
 * 解析 `/yuanshu-workbench/employee-access` 权限快照。
 * @param body - 已解析的 JSON 响应体。
 * @returns 权限快照，userId 非法或列表结构异常时返回 undefined。
 */
export function parseEmployeeAccess(body: unknown): RawEmployeeAccess | undefined {
  const data = record(responseData(body))
  if (data === undefined) return undefined
  const userId = positiveInteger(data.userId)
  if (userId === undefined) return undefined
  const roles = parseAccessRoles(data.roles)
  const permissions = parsePermissions(data.permissions)
  if (roles === undefined || permissions === undefined) return undefined
  const tenantId = text(data.tenantId)
  return {
    userId,
    ...(tenantId === undefined ? {} : { tenantId }),
    roles,
    permissions,
  }
}
