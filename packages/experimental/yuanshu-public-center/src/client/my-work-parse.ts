/**
 * 我的工作投影解析：岗位档案、简报行、风险任务与里程碑行。
 *
 * 只做字段校验与缺省保留，不生成展示文案，也不把非法响应伪装成成功。
 */
import type {
  RawHomeRows,
  RawMyWorkProfile,
  RawMyWorkRole,
  RawWorkItem,
  RawWorkItems,
} from './my-work-model.ts'
import { nonNegativeInteger, record, responseData, text } from './parse-utils.ts'

/** 解析单个生效岗位的数据范围。 */
function parseRole(entry: unknown): RawMyWorkRole | undefined {
  const row = record(entry)
  if (row === undefined) return undefined
  const name = text(row.name) ?? text(row.code)
  if (name === undefined) return undefined
  const scope = record(row.data_scope)
  const focus = record(scope?.focus_scope)
  const role: {
    name: string
    code?: string
    scopeType?: string
    department?: string
    projectCount?: number
    projectCodes: readonly string[]
  } = { name, projectCodes: [] }
  const code = text(row.code)
  if (code !== undefined) role.code = code
  const scopeType = text(scope?.scope_type)
  if (scopeType !== undefined) role.scopeType = scopeType
  const department = text(scope?.department) ?? text(row.department)
  if (department !== undefined) role.department = department
  const projectCount = nonNegativeInteger(focus?.project_count)
  if (projectCount !== undefined) role.projectCount = projectCount
  if (Array.isArray(focus?.project_codes)) {
    role.projectCodes = focus.project_codes.flatMap((item: unknown) => {
      const value = text(item)
      return value === undefined ? [] : [value]
    })
  }
  return role
}

/** 解析可见能力名称列表；字符串与对象条目都兼容。 */
function parseCapabilities(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const seen = new Set<string>()
  const names: string[] = []
  for (const entry of value) {
    const row = record(entry)
    const name = typeof entry === 'string'
      ? text(entry)
      : text(row?.name) ?? text(row?.title) ?? text(row?.code)
    if (name === undefined || seen.has(name)) continue
    seen.add(name)
    names.push(name)
  }
  return names
}

/**
 * 解析岗位与范围档案 `{ code, data }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 解析后的档案投影，缺少业务数据时返回 undefined。
 */
export function parseMyWorkProfile(body: unknown): RawMyWorkProfile | undefined {
  const data = record(responseData(body))
  if (data === undefined) return undefined
  const roles: RawMyWorkRole[] = []
  if (Array.isArray(data.active_roles)) {
    for (const entry of data.active_roles) {
      const role = parseRole(entry)
      if (role !== undefined) roles.push(role)
    }
  }
  const workbench = record(data.workbench)
  const tenant = record(data.tenant)
  const workbenchName = text(workbench?.name) ?? text(workbench?.title) ?? text(data.workbench)
  const tenantName = text(tenant?.name) ?? text(tenant?.title) ?? text(tenant?.tenant_name) ?? text(data.tenant)
  const capabilities = parseCapabilities(data.visible_capabilities)
  return {
    roles,
    ...(workbenchName === undefined ? {} : { workbenchName }),
    ...(tenantName === undefined ? {} : { tenantName }),
    ...(capabilities === undefined ? {} : { capabilities }),
  }
}

/**
 * 解析宿主 home 接口的行投影；要求 rows 数组存在。
 * @param body - 已解析的 JSON 响应体。
 * @returns 行投影，响应缺少 rows 数组时返回 undefined。
 */
export function parseHomeRows(body: unknown): RawHomeRows | undefined {
  const root = record(body)
  if (root === undefined || !Array.isArray(root.rows)) return undefined
  const rows: { readonly title: string; readonly detail: string }[] = []
  for (const entry of root.rows) {
    const row = record(entry)
    const title = text(row?.title)
    if (row === undefined || title === undefined) continue
    rows.push({ title, detail: typeof row.detail === 'string' ? row.detail : '' })
  }
  return { name: typeof root.name === 'string' ? root.name : '', rows }
}

/** 解析单条风险或任务项；字段缺失时保留空值。 */
function parseWorkItem(entry: unknown): RawWorkItem | undefined {
  const row = record(entry)
  if (row === undefined) return undefined
  const kind = row.kind
  const id = row.id
  const title = text(row.title)
  if ((kind !== 'risk' && kind !== 'task') || typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || title === undefined) {
    return undefined
  }
  const item: {
    kind: 'risk' | 'task'
    id: number
    title: string
    code?: string
    project?: string
    owner?: string
    deadline?: string
    status?: string
  } = { kind, id, title }
  for (const key of ['code', 'project', 'owner', 'deadline', 'status'] as const) {
    const value = text(row[key])
    if (value !== undefined) item[key] = value
  }
  return item
}

/**
 * 解析宿主工作台风险与任务投影；要求 items 数组存在。
 * @param body - 已解析的 JSON 响应体。
 * @returns 风险任务投影，响应缺少 items 数组时返回 undefined。
 */
export function parseWorkItems(body: unknown): RawWorkItems | undefined {
  const root = record(body)
  if (root === undefined || !Array.isArray(root.items)) return undefined
  const items: RawWorkItem[] = []
  for (const entry of root.items) {
    const item = parseWorkItem(entry)
    if (item !== undefined) items.push(item)
  }
  return { name: typeof root.name === 'string' ? root.name : '', items }
}
