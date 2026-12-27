/** 人力单据卡片投影：按 schema 的中文字段名与字典枚举把记录行转为摘要卡片，不访问网络。 */
import { businessObject } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrCardField, HrFieldDef, HrFieldOption, HrRecordCard, HrRecordRow, HrResourceCardsModel, HrResourceSchema, HrStatusOption } from './hr-resource-model.ts'

const MAX_CARD_FIELDS = 5

function object(value: unknown): Record<string, unknown> | undefined {
  return businessObject(value) ? value : undefined
}

function parseEnumLabels(value: unknown): Readonly<Record<string, string>> {
  const labels: Record<string, string> = {}
  if (Array.isArray(value)) {
    for (const entry of value) {
      const row = object(entry)
      if (row !== undefined && typeof row.value === 'string' && typeof row.label === 'string') labels[row.value] = row.label
    }
    return labels
  }
  const map = object(value)
  if (map !== undefined) {
    for (const [key, label] of Object.entries(map)) if (typeof label === 'string') labels[key] = label
  }
  return labels
}

function parseFieldOptions(value: unknown, labels: Readonly<Record<string, string>>): readonly HrFieldOption[] {
  if (Array.isArray(value)) {
    const options: HrFieldOption[] = []
    for (const entry of value) {
      const row = object(entry)
      if (row === undefined) continue
      const raw = row.value
      if (typeof raw !== 'string' && typeof raw !== 'number') continue
      const optionValue = String(raw)
      options.push({ value: optionValue, label: typeof row.label === 'string' && row.label !== '' ? row.label : optionValue })
    }
    return options
  }
  const entries = Object.entries(labels)
  return entries.length > 0 ? entries.map(([value, label]) => ({ value, label })) : []
}

function parseWritableNames(value: unknown): ReadonlySet<string> | undefined {
  if (!Array.isArray(value)) return undefined
  return new Set(value.filter((name): name is string => typeof name === 'string' && name !== ''))
}

function parseFieldDefs(value: unknown, requiredNames: ReadonlySet<string>,
  writableNames: ReadonlySet<string> | undefined): readonly HrFieldDef[] {
  if (!Array.isArray(value)) return []
  const fields: HrFieldDef[] = []
  for (const entry of value) {
    const field = object(entry)
    if (field === undefined) continue
    const name = field.name
    if (typeof name !== 'string' || name === '' || fields.some(item => item.name === name)) continue
    const enumLabels = parseEnumLabels(field.enum)
    const options = parseFieldOptions(field.enum, enumLabels)
    const reference = object(field.reference)
    const domain = reference !== undefined && typeof reference.domain === 'string' && reference.domain !== '' ? reference.domain : undefined
    const parent = reference !== undefined && typeof reference.parent === 'string' && reference.parent !== '' ? reference.parent : undefined
    const backfill = reference !== undefined && Array.isArray(reference.backfill)
      ? reference.backfill.filter((item): item is string => typeof item === 'string' && item !== '') : undefined
    const min = typeof field.min === 'number' && Number.isFinite(field.min) ? field.min : undefined
    const max = typeof field.max === 'number' && Number.isFinite(field.max) ? field.max : undefined
    const maxLength = typeof field.max_length === 'number' && Number.isSafeInteger(field.max_length) && field.max_length > 0 ? field.max_length : undefined
    fields.push({
      name,
      title: typeof field.title === 'string' && field.title !== '' ? field.title : name,
      type: typeof field.type === 'string' ? field.type : undefined,
      widget: typeof field.widget === 'string' ? field.widget : undefined,
      enumLabels,
      required: field.required === true || requiredNames.has(name),
      ...(typeof field.format === 'string' && field.format !== '' ? { format: field.format } : {}),
      ...(options.length > 0 ? { options } : {}),
      ...(domain === undefined ? {} : { reference: domain }),
      ...(parent === undefined ? {} : { referenceParent: parent }),
      ...(backfill === undefined || backfill.length === 0 ? {} : { referenceBackfill: backfill }),
      ...(reference !== undefined && reference.text === true ? { referenceText: true } : {}),
      ...(writableNames === undefined ? {} : { writable: writableNames.has(name) }),
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
      ...(maxLength === undefined ? {} : { maxLength }),
      ...(typeof field.description === 'string' && field.description !== '' ? { description: field.description } : {}),
    })
  }
  return fields
}

function parseSchema(resource: string, value: unknown): HrResourceSchema | undefined {
  const schema = object(value)
  if (schema === undefined) return undefined
  const states = Array.isArray(schema.states)
    ? schema.states.filter((state): state is string => typeof state === 'string')
    : []
  const requiredNames = new Set(Array.isArray(schema.required)
    ? schema.required.filter((name): name is string => typeof name === 'string')
    : [])
  const writableNames = parseWritableNames(schema.fields)
  const transitions = Array.isArray(schema.transitions)
    ? schema.transitions.filter((item): item is string => typeof item === 'string' && item !== '') : undefined
  return {
    resource,
    title: typeof schema.title === 'string' ? schema.title : '',
    description: typeof schema.description === 'string' ? schema.description : '',
    statusField: typeof schema.status_field === 'string' && schema.status_field !== '' ? schema.status_field : undefined,
    ...(typeof schema.default_status === 'string' && schema.default_status !== '' ? { defaultStatus: schema.default_status } : {}),
    states,
    statusLabels: parseEnumLabels(schema.status_labels),
    ...(transitions === undefined || transitions.length === 0 ? {} : { transitions }),
    fields: parseFieldDefs(schema.field_defs, requiredNames, writableNames),
  }
}

/** 列表响应返回但表单契约未声明的只读展示字段；仅用于卡片与详情显示，不参与提交。 */
const RESPONSE_DISPLAY_FIELDS: Readonly<Record<string, readonly HrFieldDef[]>> = {
  members: [
    { name: 'nickname', title: '姓名', type: 'string', widget: undefined, enumLabels: {}, writable: false },
    { name: 'department_name', title: '当前部门', type: 'string', widget: undefined, enumLabels: {}, writable: false },
  ],
}

/**
 * 解析 /hr/schema 返回的 data，按资源标识生成字段契约与字典枚举。
 * @param raw - 后台 data 字段。
 * @returns 可识别的资源 schema 映射；无法识别的条目被忽略。
 */
export function parseHrSchemaMap(raw: unknown): Readonly<Record<string, HrResourceSchema>> {
  const map = object(raw)
  if (map === undefined) return {}
  const result: Record<string, HrResourceSchema> = {}
  for (const [resource, value] of Object.entries(map)) {
    const parsed = parseSchema(resource, value)
    if (parsed === undefined) continue
    const extras = (RESPONSE_DISPLAY_FIELDS[resource] ?? []).filter(field => !parsed.fields.some(item => item.name === field.name))
    result[resource] = extras.length === 0 ? parsed : { ...parsed, fields: [...parsed.fields, ...extras] }
  }
  return result
}

/** 按资源指定列表摘要字段，优先于通用人员/部门/岗位筛选；未列出的资源沿用通用规则。 */
const LIST_SUMMARY_FIELDS: Readonly<Record<string, readonly string[]>> = {
  candidates: ['position_id', 'current_company'],
  applications: ['candidate_id', 'request_id'],
  interviews: ['application_id', 'interviewer_user_id', 'scheduled_at'],
  offers: ['candidate_id', 'position_id'],
  'onboarding-requests': ['department_id', 'position_id', 'planned_start_date'],
  lifecycle: ['employee_id', 'onboard_date'],
  assignments: ['department_id', 'position_id'],
  contracts: ['employee_id', 'end_date'],
  'probation-reviews': ['employee_id', 'due_date'],
  'employee-changes': ['employee_id', 'target_department_id', 'target_position_id'],
  'performance-results': ['employee_id', 'cycle_id'],
  'performance-appeals': ['employee_id', 'appeal_no'],
  'performance-goals': ['employee_id', 'cycle_id'],
  'performance-scores': ['employee_id', 'cycle_id'],
  'performance-cycles': ['period', 'cycle_no'],
  'improvement-plans': ['employee_id', 'start_date', 'end_date'],
  'performance-recoveries': ['employee_id'],
  'training-courses': ['course_no', 'valid_days'],
  'training-records': ['employee_id', 'certificate_expires_at'],
  'succession-plans': ['lifecycle_id', 'successor_user_id', 'ready_date'],
  'payroll-runs': ['period', 'run_type'],
  'payroll-items': ['employee_id', 'gross_cents'],
  'payroll-variance-tasks': ['task_no', 'owner_user_id'],
  offboardings: ['employee_id', 'last_work_date'],
  'offboarding-tasks': ['offboarding_id', 'due_date'],
  'salary-bands': ['job_grade', 'effective_from'],
}

const CENTS_FIELD = /_cents$/u

/** 金额字段标题去掉「（分）」单位，展示值与列标题统一为元。 */
function displayTitle(field: HrFieldDef): string {
  if (!CENTS_FIELD.test(field.name)) return field.title
  return field.title.replace(/（分）/gu, '').trim() || field.title
}

/** 把分金额格式化为带千分位的元文本；非数字返回 undefined。 */
function centsText(value: unknown): string | undefined {
  const number = typeof value === 'number' ? value
    : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  if (!Number.isFinite(number)) return undefined
  return `${(number / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`
}

function formatRaw(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return undefined
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/u.test(trimmed) ? trimmed.slice(0, 16).replace('T', ' ') : trimmed
  }
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : undefined
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (Array.isArray(value)) {
    const parts = value.map(formatRaw).filter((part): part is string => part !== undefined)
    return parts.length > 0 ? parts.join('、') : undefined
  }
  return undefined
}

function fieldValue(row: HrRecordRow, field: HrFieldDef, references: Record<string, unknown> | undefined): string | undefined {
  const reference = references?.[field.name]
  if (typeof reference === 'string' && reference.trim() !== '') return reference
  const raw = row[field.name]
  if (raw === null || raw === undefined) return undefined
  if (CENTS_FIELD.test(field.name)) return centsText(raw)
  const rawText = typeof raw === 'string' ? raw : typeof raw === 'number' || typeof raw === 'boolean' ? String(raw) : undefined
  if (rawText !== undefined && field.enumLabels[rawText] !== undefined) return field.enumLabels[rawText]
  if (field.type === 'object' || field.type === 'array' || field.widget === 'json') return undefined
  if ((field.format === 'date' || field.widget === 'date') && typeof raw === 'string') {
    const matched = /^(\d{4}-\d{2}-\d{2})/u.exec(raw.trim())
    if (matched?.[1] !== undefined) return matched[1]
  }
  return formatRaw(raw)
}

function isCompactField(field: HrFieldDef): boolean {
  return field.widget !== 'json' && field.type !== 'object' && field.type !== 'array'
}

const SUMMARY_PERSON_FIELD = /^(?:employee_id|candidate_id|successor_user_id|owner_user_id|nickname)$/u
const SUMMARY_ORG_FIELD = /^(?:(?:target_)?department_id|(?:target_)?position_id|department_name)$/u

/** 列表摘要只保留人员、部门与岗位字段；其余字段放入右侧详情。 */
function isListSummaryField(field: HrFieldDef): boolean {
  return SUMMARY_PERSON_FIELD.test(field.name) || SUMMARY_ORG_FIELD.test(field.name)
}

function cardFor(row: HrRecordRow, index: number, schema: HrResourceSchema | undefined): HrRecordCard {
  const id = row.id
  const key = typeof id === 'number' || typeof id === 'string' ? id : index
  const references = object(row._reference_labels)
  if (schema === undefined) {
    const fields: HrCardField[] = Object.entries(row)
      .filter(([name]) => name !== 'id' && !name.startsWith('_'))
      .slice(0, MAX_CARD_FIELDS)
      .flatMap(([name, value]) => {
        const text = formatRaw(value)
        return text === undefined ? [] : [{ label: name, value: text }]
      })
    return { key, heading: `记录 #${String(key)}`, statusLabel: undefined, fields, listFields: fields.slice(0, 3) }
  }
  const statusField = schema.statusField
  const statusOption = statusField === undefined ? undefined : schema.fields.find(field => field.name === statusField)
  const statusRaw = statusField === undefined ? undefined : row[statusField]
  const statusText = typeof statusRaw === 'string' || typeof statusRaw === 'number' ? String(statusRaw) : undefined
  const statusLabel = statusText === undefined ? undefined
    : schema.statusLabels[statusText] ?? statusOption?.enumLabels[statusText] ?? statusText
  const candidates = schema.fields.filter(field => field.name !== statusField && isCompactField(field))
  const valued = candidates.flatMap((field) => {
    const value = fieldValue(row, field, references)
    return value === undefined ? [] : [{ field, value }]
  })
  const short = valued.filter(entry => entry.value.length <= 40)
  const headingEntry = short.find(entry => /(?:name|title)$/u.test(entry.field.name))
    ?? short.find(entry => /_no$/u.test(entry.field.name) && entry.field.name !== 'version_no')
    ?? short.find(entry => /_code$/u.test(entry.field.name))
    ?? short[0]
  const heading = headingEntry === undefined ? `记录 #${String(key)}` : headingEntry.value
  const fields = valued
    .filter(entry => entry !== headingEntry && entry.value.length <= 80)
    .slice(0, MAX_CARD_FIELDS)
    .map(entry => ({ label: displayTitle(entry.field), value: entry.value }))
  const configuredNames = schema.resource === undefined ? undefined : LIST_SUMMARY_FIELDS[schema.resource]
  const configuredEntries = configuredNames === undefined ? [] : configuredNames.flatMap((name) => {
    const entry = valued.find(item => item.field.name === name)
    return entry === undefined || entry === headingEntry || entry.value.length > 80 ? [] : [entry]
  })
  const summaryEntries = valued
    .filter(entry => entry !== headingEntry && isListSummaryField(entry.field) && entry.value.length <= 80)
  // 没有资源专用摘要或人员、部门、岗位字段时退回展示可区分的文字字段，避免同标题记录无法辨认。
  const fallbackEntries = valued
    .filter(entry => entry !== headingEntry && entry.value.length <= 80
      && entry.field.name !== 'version_no' && entry.field.widget !== 'number'
      && entry.field.type !== 'number' && entry.field.type !== 'integer')
  const listEntries = configuredEntries.length > 0 ? configuredEntries
    : summaryEntries.length > 0 ? summaryEntries.slice(0, 3) : fallbackEntries.slice(0, 2)
  const listFields = listEntries.map(entry => ({ label: displayTitle(entry.field), value: entry.value }))
  return { key, heading, statusLabel, fields, listFields }
}

/**
 * 把一页记录投影为摘要卡片与状态筛选项。
 * @param schema - 该资源的表单契约；缺失时仅用记录键与 id 展示。
 * @param rows - 当前页原始记录。
 * @returns 卡片模型与状态筛选选项。
 */
export function hrResourceCards(schema: HrResourceSchema | undefined, rows: readonly HrRecordRow[]): HrResourceCardsModel {
  const cards = rows.map((row, index) => cardFor(row, index, schema))
  const statusOptions: HrStatusOption[] = schema === undefined || schema.states.length === 0
    ? []
    : [{ value: '', label: '全部状态' }, ...schema.states.map(value => ({ value, label: schema.statusLabels[value] ?? value }))]
  return { cards, statusOptions }
}
