/**
 * 我的工作投影解析：岗位档案、每日简报、决策队列、工作台投影与日报周报。
 *
 * 只做字段校验与缺省保留，不生成展示文案，也不把非法响应伪装成成功。
 */
import type {
  RawBriefingRow,
  RawDecisionItem,
  RawDecisionQueue,
  RawHomeRow,
  RawMyWorkBriefing,
  RawMyWorkProfile,
  RawMyWorkRole,
  RawWorkItem,
  RawWorkbenchHome,
} from './my-work-model.ts'
import { businessData, nonNegativeInteger, record, text } from './parse-utils.ts'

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
  const data = record(businessData(body))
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
  const workbenchCode = text(workbench?.code)
  const workbenchName = text(workbench?.name) ?? text(workbench?.title) ?? text(data.workbench)
  const tenantName = text(tenant?.name) ?? text(tenant?.title) ?? text(tenant?.tenant_name) ?? text(data.tenant)
  const capabilities = parseCapabilities(data.visible_capabilities)
  return {
    roles,
    ...(workbenchCode === undefined ? {} : { workbenchCode }),
    ...(workbenchName === undefined ? {} : { workbenchName }),
    ...(tenantName === undefined ? {} : { tenantName }),
    ...(capabilities === undefined ? {} : { capabilities }),
  }
}

/** 读取一行中的首个可用文本。 */
function firstText(row: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = text(row[key])
    if (value !== undefined) return value
  }
  return undefined
}

/** 解析简报中的事项行；兼容字符串与对象条目。 */
function briefingRows(value: unknown): RawBriefingRow[] {
  if (!Array.isArray(value)) return []
  const rows: RawBriefingRow[] = []
  for (const entry of value) {
    if (typeof entry === 'string') {
      const title = text(entry)
      if (title !== undefined) rows.push({ title, detail: '' })
      continue
    }
    const row = record(entry)
    if (row === undefined) continue
    const title = firstText(row, ['title', 'label', 'name', 'content', 'text'])
    const detail = firstText(row, ['detail', 'value', 'description', 'reason', 'summary'])
    if (title === undefined) {
      if (detail !== undefined) rows.push({ title: detail, detail: '' })
      continue
    }
    rows.push({ title, detail: detail ?? '' })
  }
  return rows
}

/**
 * 解析每日简报 `{ code, data: { greeting, kpis, today, exceptions } }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 简报投影；响应缺少业务对象时返回 undefined。
 */
export function parseBriefing(body: unknown): RawMyWorkBriefing | undefined {
  const data = record(businessData(body))
  if (data === undefined) return undefined
  const kpis: RawMyWorkBriefing['kpis'][number][] = []
  if (Array.isArray(data.kpis)) {
    for (const entry of data.kpis) {
      const row = record(entry)
      const label = row === undefined ? undefined : text(row.label)
      if (row === undefined || label === undefined) continue
      const raw = row.value
      const value = typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : text(raw)
      if (value !== undefined) kpis.push({ label, value })
    }
  }
  const greeting = text(data.greeting)
  const generatedAt = text(data.generated_at)
  return {
    kpis,
    today: briefingRows(data.today),
    exceptions: briefingRows(data.exceptions),
    ...(greeting === undefined ? {} : { greeting }),
    ...(generatedAt === undefined ? {} : { generatedAt }),
  }
}

/** 解析证据字段为可展示文本；支持字符串、数字与对象数组。 */
function evidenceText(value: unknown): string | undefined {
  if (typeof value === 'string') return text(value)
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (!Array.isArray(value)) {
    const row = record(value)
    return row === undefined ? undefined : firstText(row, ['title', 'label', 'name', 'detail', 'value', 'message'])
  }
  const parts: string[] = []
  for (const entry of value) {
    const part = evidenceText(entry)
    if (part !== undefined) parts.push(part)
  }
  return parts.length === 0 ? undefined : parts.join('；')
}

/**
 * 解析岗位决策队列 `{ code, data: { items } }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 决策队列投影；缺少 items 数组时返回 undefined。
 */
export function parseDecisionQueue(body: unknown): RawDecisionQueue | undefined {
  const data = record(businessData(body))
  if (data === undefined || !Array.isArray(data.items)) return undefined
  const items: RawDecisionItem[] = []
  data.items.forEach((entry, index) => {
    const row = record(entry)
    if (row === undefined) return
    const title = firstText(row, ['title', 'name'])
    if (title === undefined) return
    const item = {
      id: firstText(row, ['record_code', 'record_id', 'id']) ?? `decision-${index}`,
      title,
      ...optional('domain', firstText(row, ['domain'])),
      ...optional('severity', firstText(row, ['severity'])),
      ...optional('deadline', firstText(row, ['deadline', 'plan_date', 'due_date'])),
      ...optional('recommendation', firstText(row, ['recommendation', 'suggestion'])),
      ...optional('evidence', evidenceText(row.evidence)),
      ...optional('workbench', firstText(row, ['workbench'])),
      ...optional('recordCode', firstText(row, ['record_code'])),
      ...optional('projectName', firstText(row, ['project_name'])),
    }
    items.push(item)
  })
  return { items }
}

/** 条件展开可选字段，避免把 undefined 写入对象。 */
function optional<K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> {
  return value === undefined ? {} : { [key]: value } as Record<K, V>
}

/** 解析工作台主页单条任务或风险。 */
function parseHomeItem(entry: unknown, kind: 'risk' | 'task', index: number): RawWorkItem | undefined {
  const row = record(entry)
  if (row === undefined) return undefined
  const title = kind === 'risk'
    ? firstText(row, ['title', 'name']) : firstText(row, ['name', 'title'])
  if (title === undefined) return undefined
  const rawId = row.id
  const id = typeof rawId === 'number' && Number.isSafeInteger(rawId) && rawId > 0 ? rawId : index + 1
  const code = kind === 'risk' ? firstText(row, ['risk_code', 'code']) : firstText(row, ['code'])
  const project = firstText(row, ['project_name'])
  const owner = kind === 'risk'
    ? firstText(row, ['handler_name', 'owner_name']) : firstText(row, ['owner_name', 'owner'])
  const deadline = kind === 'risk'
    ? firstText(row, ['deadline', 'plan_date']) : firstText(row, ['plan_end', 'deadline'])
  const status = firstText(row, ['status'])
  return {
    kind, id, title,
    ...optional('code', code), ...optional('project', project), ...optional('owner', owner),
    ...optional('deadline', deadline), ...optional('status', status),
  }
}

/** 解析工作台里程碑行，保留项目与计划日期，不拼接状态编码。 */
function parseHomeMilestones(value: unknown): RawHomeRow[] {
  if (!Array.isArray(value)) return []
  const rows: RawHomeRow[] = []
  for (const entry of value) {
    const row = record(entry)
    if (row === undefined) continue
    const title = firstText(row, ['name', 'title', 'milestone_name'])
    if (title === undefined) continue
    const planDate = firstText(row, ['plan_date', 'deadline'])
    const date = planDate !== undefined && /^\d{4}-\d{2}-\d{2}/u.test(planDate) ? planDate.slice(0, 10) : undefined
    const detail = [firstText(row, ['project_name']), planDate]
      .filter((part): part is string => part !== undefined).join(' · ')
    rows.push({ title, detail, ...(date === undefined ? {} : { date }) })
  }
  return rows
}

/**
 * 解析 REST 工作台首页投影 `{ code, data: { metrics, risks, my_tasks, milestones } }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 工作台投影；缺少业务对象时返回 undefined。
 */
export function parseWorkbenchHome(body: unknown): RawWorkbenchHome | undefined {
  const data = record(businessData(body))
  if (data === undefined) return undefined
  const workbench = record(data.workbench)
  const name = firstText(workbench ?? {}, ['name', 'title']) ?? firstText(data, ['title', 'name']) ?? ''
  const metrics: Record<string, number> = {}
  const rawMetrics = record(data.metrics)
  if (rawMetrics !== undefined) {
    for (const [key, value] of Object.entries(rawMetrics)) {
      if (typeof value === 'number' && Number.isFinite(value)) metrics[key] = value
    }
  }
  const items: RawWorkItem[] = []
  if (Array.isArray(data.risks)) {
    data.risks.forEach((entry, index) => {
      const item = parseHomeItem(entry, 'risk', index)
      if (item !== undefined) items.push(item)
    })
  }
  const tasks = Array.isArray(data.my_tasks) ? data.my_tasks : Array.isArray(data.tasks) ? data.tasks : []
  tasks.forEach((entry, index) => {
    const item = parseHomeItem(entry, 'task', index)
    if (item !== undefined) items.push(item)
  })
  const scope = record(data.data_scope)
  const dataScope = text(scope?.scope_type) ?? text(data.data_scope)
  return {
    name, items, metrics,
    milestones: parseHomeMilestones(data.milestones),
    ...(dataScope === undefined ? {} : { dataScope }),
  }
}

/**
 * 解析项目运营计数投影 `{ total }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 可访问项目总数；缺少合法总数时返回 undefined。
 */
export function parseProjectTotal(body: unknown): number | undefined {
  const root = record(body)
  return nonNegativeInteger(root?.total)
}
