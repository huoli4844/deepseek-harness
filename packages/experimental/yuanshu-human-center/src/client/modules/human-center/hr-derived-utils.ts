/** 人力专题视图公共格式化：只从真实字段、字典与引用标签取值，缺失不填零。 */
import { formatBeijingDateTime } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { businessObject } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrFieldDef, HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 本地日期文本 YYYY-MM-DD；用于日历与逾期判断。 */
export function localDateText(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** 提取日期字段的 YYYY-MM-DD 部分。 */
export function dateOnly(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  const matched = /^(\d{4}-\d{2}-\d{2})/u.exec(trimmed)
  return matched?.[1]
}

/** 计算日期距离今天的天数；负数表示已过期。 */
export function daysFromToday(dateText: string, today: string): number | undefined {
  const target = Date.parse(`${dateText}T00:00:00Z`)
  const anchor = Date.parse(`${today}T00:00:00Z`)
  if (!Number.isFinite(target) || !Number.isFinite(anchor)) return undefined
  return Math.round((target - anchor) / 86_400_000)
}

/** 将记录 ID 统一为字符串；缺失时返回 undefined。 */
export function rowId(row: HrRecordRow | undefined): string | undefined {
  const id = row?.id
  return typeof id === 'number' || typeof id === 'string' ? String(id) : undefined
}

/** 判断两个记录或引用编号是否指向同一记录。 */
export function sameId(left: unknown, right: unknown): boolean {
  const leftText = scalarText(left)
  const rightText = scalarText(right)
  return leftText !== undefined && leftText === rightText
}

function object(value: unknown): Record<string, unknown> | undefined {
  return businessObject(value) ? value : undefined
}

/** 按字段定义把枚举原值翻译为中文标签。 */
export function fieldDefOf(schema: HrResourceSchema | undefined, name: string): HrFieldDef | undefined {
  return schema?.fields.find(field => field.name === name)
}

/** 只把字符串、数字、布尔值转换为展示文本，对象等复杂值返回 undefined。 */
export function scalarText(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value.trim()
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : undefined
  if (typeof value === 'boolean') return value ? '是' : '否'
  return undefined
}

/** 读取引用标签；不存在时返回 undefined。 */
export function referenceLabel(row: HrRecordRow, name: string): string | undefined {
  const labels = object(row._reference_labels)
  const label = labels?.[name]
  return typeof label === 'string' && label.trim() !== '' ? label.trim() : undefined
}

/** 读取字段的展示值：引用标签优先，其次字典枚举或原值。 */
export function fieldDisplay(schema: HrResourceSchema | undefined, row: HrRecordRow, name: string): string | undefined {
  const reference = referenceLabel(row, name)
  if (reference !== undefined) return reference
  const text = scalarText(row[name])
  if (text === undefined) return undefined
  if (schema?.statusField === name && schema.statusLabels[text] !== undefined) return schema.statusLabels[text]
  return fieldDefOf(schema, name)?.enumLabels[text] ?? text
}

/** 读取单据状态标签；未知状态保留原值，缺失返回 undefined。 */
export function statusText(schema: HrResourceSchema | undefined, row: HrRecordRow): string | undefined {
  const field = schema?.statusField
  if (field === undefined) return undefined
  const text = scalarText(row[field])
  if (text === undefined) return undefined
  return schema?.statusLabels[text] ?? fieldDefOf(schema, field)?.enumLabels[text] ?? text
}

/** 读取单据状态原值，便于按状态分组判断。 */
export function statusRaw(schema: HrResourceSchema | undefined, row: HrRecordRow): string | undefined {
  const field = schema?.statusField
  if (field === undefined) return undefined
  return scalarText(row[field])
}

/** 将金额（分）格式化为元；缺失或非数字返回 undefined。 */
export function formatCents(value: unknown): string | undefined {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  if (!Number.isFinite(number)) return undefined
  return (number / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** 数值字段存在性判断，包含 0 的有效性。 */
export function numericValue(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string' && value.trim() !== '') {
    const number = Number(value)
    return Number.isFinite(number) ? number : undefined
  }
  return undefined
}

/** 将基点值格式化为百分比文本；缺失、非数字或负数返回 undefined。 */
export function formatBps(value: unknown): string | undefined {
  const number = numericValue(value)
  if (number === undefined || number < 0) return undefined
  return `${(number / 100).toFixed(2).replace(/\.?0+$/u, '')}%`
}

/** 将带时区时间戳格式化为北京时间到分钟；无法识别时回退日期文本。 */
export function timestampText(value: unknown): string | undefined {
  const text = scalarText(value)
  if (text === undefined) return undefined
  return formatBeijingDateTime(text)?.slice(0, 16) ?? dateOnly(text)
}
