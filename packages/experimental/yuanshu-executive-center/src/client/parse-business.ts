/**
 * 经营工作台经营分析与岗位档案解析。
 *
 * 只做字段校验与缺省保留，不生成展示文案，也不把非法响应伪装成成功。
 */
import type {
  RawExecutiveProfile,
  RawExecutiveRole,
  RawOperatingOverview,
  RawSalesMonth,
} from './model.ts'
import { finiteNumber, nonNegativeInteger, record, text } from './parse-utils.ts'

/** 解析经营分析销售月度序列；非法月份条目直接忽略。 */
function parseSalesMonths(value: unknown): readonly RawSalesMonth[] | undefined {
  if (!Array.isArray(value)) return undefined
  const rows: RawSalesMonth[] = []
  for (const entry of value) {
    const row = record(entry)
    const month = text(row?.month)
    const amount = finiteNumber(row?.amount)
    if (month === undefined || amount === undefined || amount < 0) continue
    rows.push({ month, amount })
  }
  return rows
}

/** 解析经营分析汇总。 */
export function parseOperatingOverview(body: unknown): RawOperatingOverview | undefined {
  const root = record(body)
  if (root === undefined) return undefined
  const overview: {
    salesMonths?: readonly RawSalesMonth[]
    customerRecords?: number
    missingContacts?: number
    supplierRecords?: number
    materialRecords?: number
    pendingSuppliers?: number
    workCenters?: number
    taskRecords?: number
    riskRecords?: number
    userRecords?: number
    inventoryRecords?: number
    inspectionRecords?: number
    ncmOrders?: number
    qualityExceptions?: number
    employeeHeadcount?: number
    monthlyDepartures?: number
    contractDue60?: number
  } = {}
  const salesMonths = parseSalesMonths(root.salesMonths)
  if (salesMonths !== undefined) overview.salesMonths = salesMonths
  for (const key of ['customerRecords', 'missingContacts', 'supplierRecords', 'materialRecords', 'pendingSuppliers',
    'workCenters', 'taskRecords', 'riskRecords', 'userRecords', 'inventoryRecords',
    'inspectionRecords', 'ncmOrders', 'qualityExceptions',
    'employeeHeadcount', 'monthlyDepartures', 'contractDue60'] as const) {
    const value = nonNegativeInteger(root[key])
    if (value !== undefined) overview[key] = value
  }
  return overview
}

/** 解析单个生效岗位的数据范围。 */
function parseRole(entry: unknown): RawExecutiveRole | undefined {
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

/** 解析可见能力名称列表。 */
function parseCapabilities(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const seen = new Set<string>()
  const names: string[] = []
  for (const entry of value) {
    const recordEntry = record(entry)
    const name = typeof entry === 'string'
      ? text(entry)
      : text(recordEntry?.name) ?? text(recordEntry?.title) ?? text(recordEntry?.code)
    if (name === undefined || seen.has(name)) continue
    seen.add(name)
    names.push(name)
  }
  return names
}

/** 解析岗位与范围档案。 */
export function parseExecutiveProfile(body: unknown): RawExecutiveProfile | undefined {
  const data = record(record(body)?.data)
  if (data === undefined) return undefined
  const roles: RawExecutiveRole[] = []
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
