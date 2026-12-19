/** 人力单据卡片投影：按 schema 的中文字段名与字典枚举把记录行转为摘要卡片，不访问网络。 */
import { businessObject } from '../../shared/business-read.ts'
import type { HrCardField, HrFieldDef, HrRecordCard, HrRecordRow, HrResourceCardsModel, HrResourceSchema, HrStatusOption } from './hr-resource-model.ts'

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

function parseFieldDefs(value: unknown): readonly HrFieldDef[] {
  if (!Array.isArray(value)) return []
  const fields: HrFieldDef[] = []
  for (const entry of value) {
    const field = object(entry)
    if (field === undefined) continue
    const name = field.name
    if (typeof name !== 'string' || name === '' || fields.some(item => item.name === name)) continue
    fields.push({
      name,
      title: typeof field.title === 'string' && field.title !== '' ? field.title : name,
      type: typeof field.type === 'string' ? field.type : undefined,
      widget: typeof field.widget === 'string' ? field.widget : undefined,
      enumLabels: parseEnumLabels(field.enum),
    })
  }
  return fields
}

function parseSchema(value: unknown): HrResourceSchema | undefined {
  const schema = object(value)
  if (schema === undefined) return undefined
  const states = Array.isArray(schema.states)
    ? schema.states.filter((state): state is string => typeof state === 'string')
    : []
  return {
    title: typeof schema.title === 'string' ? schema.title : '',
    description: typeof schema.description === 'string' ? schema.description : '',
    statusField: typeof schema.status_field === 'string' && schema.status_field !== '' ? schema.status_field : undefined,
    states,
    statusLabels: parseEnumLabels(schema.status_labels),
    fields: parseFieldDefs(schema.field_defs),
  }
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
    const parsed = parseSchema(value)
    if (parsed !== undefined) result[resource] = parsed
  }
  return result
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
  const rawText = typeof raw === 'string' ? raw : typeof raw === 'number' || typeof raw === 'boolean' ? String(raw) : undefined
  if (rawText !== undefined && field.enumLabels[rawText] !== undefined) return field.enumLabels[rawText]
  if (field.type === 'object' || field.type === 'array' || field.widget === 'json') return undefined
  return formatRaw(raw)
}

function isCompactField(field: HrFieldDef): boolean {
  return field.widget !== 'json' && field.type !== 'object' && field.type !== 'array'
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
    return { key, heading: `记录 #${String(key)}`, statusLabel: undefined, fields }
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
  const headingEntry = short.find(entry => /(^|_)(name|title)$/u.test(entry.field.name))
    ?? short.find(entry => /_no$/u.test(entry.field.name))
    ?? short[0]
  const heading = headingEntry === undefined ? `记录 #${String(key)}` : headingEntry.value
  const fields = valued
    .filter(entry => entry !== headingEntry && entry.value.length <= 80)
    .slice(0, MAX_CARD_FIELDS)
    .map(entry => ({ label: entry.field.title, value: entry.value }))
  return { key, heading, statusLabel, fields }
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
