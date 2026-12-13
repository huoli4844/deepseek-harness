/** 质量字段校验、北京月份与分组计算；只处理已授权记录，不依赖 React 或网络。 */
import type { QualityDetail, QualityPeriod, QualityPoint } from './model.ts'

/** 非负有限数值；缺失值不默认为零。 */
export function qualityNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : undefined
}
/** 仅接收接口实际返回的文本与标识。 */
export function qualityText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}
/** 业务日期保留原值，带时区时间戳转换为北京时间；不解释无时区时间。 */
export function qualityDate(value: unknown): string | undefined {
  const text = qualityText(value)
  if (/^\d{4}-\d{2}-\d{2}$/u.test(text)) {
    const parsed = new Date(`${text}T00:00:00Z`)
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text ? text : undefined
  }
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/iu.test(text)) return undefined
  const date = new Date(text)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(date) : undefined
}
/** 年初至今或包含当前月的近六个北京自然月。 */
export function qualityMonths(now: Date, period: QualityPeriod): readonly string[] {
  const month = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now).slice(0, 7)
  const year = Number(month.slice(0, 4)), current = Number(month.slice(5))
  const count = period === 'year' ? current : 6
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, current - count + i, 1)).toISOString().slice(0, 7))
}
/** 全部记录字段齐备才公布总和；空集合是已验证的真实零值。 */
export function qualitySum(records: readonly QualityDetail[], key: string): number | undefined {
  let sum = 0
  for (const { record } of records) {
    const value = qualityNumber(record[key])
    if (value === undefined) return undefined
    sum += value
    if (!Number.isFinite(sum)) return undefined
  }
  return Math.round(sum * 10000) / 10000
}
/** 按正式文本值计单数，未填写单列，不把未知枚举归入某个已知类别。 */
export function qualityGroups(records: readonly QualityDetail[], key: string): readonly QualityPoint[] {
  const groups = new Map<string, QualityDetail[]>()
  for (const item of records) {
    const label = qualityText(item.record[key]).trim()
    const rows = groups.get(label) ?? []; rows.push(item); groups.set(label, rows)
  }
  return [...groups].map(([label, records]) => ({ label, value: records.length, records }))
    .sort((a, b) => b.value - a.value)
}
/** 不合格处置明细优先；头部仅在没有明细时使用，避免重复加总。 */
export function qualityDispositions(records: readonly QualityDetail[]): readonly QualityPoint[] | undefined {
  const groups = new Map<string, { value: number; records: Map<string, QualityDetail> }>()
  for (const item of records) {
    const parts: readonly unknown[] = Array.isArray(item.record.items) && item.record.items.length > 0 ? item.record.items
      : [{ disposition: item.record.disposition, quantity: item.record.disposition_qty }]
    let rowTotal = 0
    for (const part of parts) {
      if (typeof part !== 'object' || !part || Array.isArray(part)) return undefined
      const label = qualityText(Reflect.get(part, 'disposition')).trim(), amount = qualityNumber(Reflect.get(part, 'quantity'))
      if (!label || amount === undefined) return undefined
      rowTotal += amount
      const group = groups.get(label) ?? { value: 0, records: new Map<string, QualityDetail>() }
      group.value += amount; group.records.set(String(item.record.id), item); groups.set(label, group)
    }
    const defective = qualityNumber(item.record.defective_qty)
    if (defective !== undefined && rowTotal > defective + 0.00001) return undefined
  }
  return [...groups].map(([label, group]) => ({ label, value: Math.round(group.value * 10000) / 10000,
    records: [...group.records.values()] }))
}
