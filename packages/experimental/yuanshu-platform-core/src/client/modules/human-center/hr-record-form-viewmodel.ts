/** 人力单据表单视图模型：可写字段、状态流转可选值与输入值转换，均为纯函数。 */
import type { HrFieldDef, HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 状态下拉项：原值提交，中文标签展示。 */
export interface HrStatusSelectOption {
  readonly value: string
  readonly label: string
}

/** 编辑态可用的状态流转规则；restricted 为 false 时沿用字段自带枚举。 */
export interface HrStatusFlow {
  readonly statusField: HrFieldDef | undefined
  readonly currentStatus: string
  readonly initialStatus: string | undefined
  readonly restricted: boolean
  /** 当前单据已进入流转后的受保护状态：状态字段只能通过「下一步」流转，其他字段仍可编辑。 */
  readonly protectedState: boolean
  readonly options: readonly HrStatusSelectOption[]
}

/** 表单字段值转换结果：失败时携带面向用户的错误说明。 */
export interface HrPayloadValue {
  readonly value?: unknown
  readonly error?: string
}

/**
 * 取出可提交字段；后台 schema.fields 未声明时保留全部字段。
 * @param schema - 资源表单契约。
 * @returns 允许在新增或编辑表单中提交的字段。
 */
export function hrEditableFields(schema: HrResourceSchema | undefined): readonly HrFieldDef[] {
  return (schema?.fields ?? []).filter(field => field.writable !== false)
}

function statusLabel(schema: HrResourceSchema, field: HrFieldDef | undefined, value: string): string {
  return schema.statusLabels[value] ?? field?.options?.find(option => option.value === value)?.label
    ?? field?.enumLabels[value] ?? value
}

/**
 * 按 schema.transitions 计算编辑时可选的状态值；首项为初始状态，其余为 FROM>TO。
 * @param schema - 资源表单契约。
 * @param record - 当前编辑记录；新增时为 undefined。
 * @returns 状态字段、当前状态与可选流转项。
 */
export function hrStatusFlow(schema: HrResourceSchema | undefined, record: HrRecordRow | undefined): HrStatusFlow {
  const statusField = schema === undefined || schema.statusField === undefined
    ? undefined : hrEditableFields(schema).find(field => field.name === schema.statusField)
  const rawCurrent = statusField === undefined || record === undefined ? undefined : record[statusField.name]
  const currentStatus = typeof rawCurrent === 'string' || typeof rawCurrent === 'number' ? String(rawCurrent) : ''
  const transitions = schema?.transitions ?? []
  const initialStatus = transitions.find(item => !item.includes('>'))
  const pairs = transitions.flatMap((item) => {
    const [from, to] = item.split('>')
    return from !== undefined && from !== '' && to !== undefined && to !== ''
      ? [{ from, to }] : []
  })
  const restricted = pairs.length > 0
  const protectedState = restricted && initialStatus !== undefined
    && currentStatus !== '' && currentStatus !== initialStatus
  const options: HrStatusSelectOption[] = restricted && schema !== undefined
    ? [...new Set([currentStatus, ...pairs.filter(pair => pair.from === currentStatus).map(pair => pair.to)])]
      .filter(value => value !== '')
      .map(value => ({ value, label: statusLabel(schema, statusField, value) }))
    : []
  return { statusField, currentStatus, initialStatus, restricted, protectedState, options }
}

/**
 * 计算单据详情可执行的下一步状态动作：只在后台声明流转规则的资源上给出当前状态的合法后继状态。
 * @param schema - 资源表单契约。
 * @param record - 当前查看的记录。
 * @returns 不含当前状态的可选下一步状态。
 */
export function hrStatusActions(schema: HrResourceSchema | undefined, record: HrRecordRow | undefined): readonly HrStatusSelectOption[] {
  const flow = hrStatusFlow(schema, record)
  if (!flow.restricted || flow.currentStatus === '') return []
  return flow.options.filter(option => option.value !== flow.currentStatus)
}

/**
 * 把后台原始字段值转换成表单输入框文本，保留日期与月份的输入格式。
 * @param field - 字段定义。
 * @param raw - 后台返回值。
 * @returns 输入框显示文本。
 */
export function hrInputValue(field: HrFieldDef, raw: unknown): string {
  if (raw === null || raw === undefined) return ''
  if (typeof raw === 'boolean') return raw ? 'true' : 'false'
  if ((field.widget === 'date' || field.format === 'date') && typeof raw === 'string') {
    const matched = /^(\d{4}-\d{2}-\d{2})/u.exec(raw)
    return matched?.[1] ?? raw
  }
  if (field.widget === 'datetime' && typeof raw === 'string') {
    const matched = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/u.exec(raw)
    return matched === null ? raw : `${matched[1] ?? ''}T${matched[2] ?? ''}`
  }
  if (field.widget === 'month' && typeof raw === 'string') return raw.slice(0, 7)
  if (typeof raw === 'object') return JSON.stringify(raw)
  if (typeof raw === 'number') return String(raw)
  return typeof raw === 'string' ? raw : ''
}

/**
 * 把表单输入文本转换成接口请求值并校验数字范围。
 * @param field - 字段定义。
 * @param raw - 输入框文本。
 * @returns 转换后的值与可选的校验错误。
 */
export function hrPayloadValue(field: HrFieldDef, raw: string): HrPayloadValue {
  const text = raw.trim()
  if (field.widget === 'switch') return { value: raw === 'true' }
  if (field.widget === 'json') {
    try {
      const parsed: unknown = JSON.parse(raw)
      return { value: parsed }
    } catch {
      return { error: `${field.title} 需要填写有效的 JSON。` }
    }
  }
  if (field.type === 'integer' || field.type === 'number' || field.widget === 'number') {
    const number = Number(text)
    if (!Number.isFinite(number)) return { error: `${field.title} 需要填写有效数字。` }
    if (field.type === 'integer' && !Number.isInteger(number)) return { error: `${field.title} 需要填写整数。` }
    if (field.min !== undefined && number < field.min) return { error: `${field.title} 不能小于 ${String(field.min)}。` }
    if (field.max !== undefined && number > field.max) return { error: `${field.title} 不能大于 ${String(field.max)}。` }
    return { value: number }
  }
  if (field.widget === 'datetime' && text !== '') {
    const normalized = text.replace('T', ' ')
    return { value: normalized.length === 16 ? `${normalized}:00` : normalized }
  }
  return { value: text }
}
