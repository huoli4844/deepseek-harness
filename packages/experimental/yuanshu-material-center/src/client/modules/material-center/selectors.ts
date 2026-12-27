/** 物资字段与日期选择器；按真实字段校验，不猜测数量、单位或时区，不依赖网络与 React。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialDetail, MaterialPeriod, MaterialPoint } from './model.ts'

/** 字符串及数值标识，空值不转换为零。 */
export function materialText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}
/** 接受有限十进制数，库存负值保留用于异常识别。 */
export function materialNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}
/** 原日期保留，时间戳只解释显式时区；非法日期与无时区时间保持未知。 */
export function materialDate(value: unknown): string | undefined {
  const text = materialText(value)
  if (/^\d{4}-\d{2}-\d{2}$/u.test(text)) {
    const date = new Date(`${text}T00:00:00Z`)
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : undefined
  }
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/iu.test(text)) return undefined
  const date = new Date(text)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(date) : undefined
}
/** 按北京时间计算年初至当前月或近六个自然月。 */
export function materialMonths(now: Date, period: MaterialPeriod): readonly string[] {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)), count = period === 'year' ? month : 6
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, month - count + i, 1)).toISOString().slice(0, 7))
}
/** 分布以记录数计，包含未填写项，不把不同物料数量相加。 */
export function materialGroups(records: readonly MaterialDetail[], key: string): readonly MaterialPoint[] {
  const groups = new Map<string, MaterialDetail[]>()
  for (const item of records) {
    const label = materialText(item.record[key]), rows = groups.get(label) ?? []
    rows.push(item); groups.set(label, rows)
  }
  return [...groups].map(([label, records]) => ({ label, value: records.length, records })).sort((a, b) => b.value - a.value)
}
/** 计量单位来自记录或唯一匹配的物料档案；两者冲突时停止汇总。 */
export function materialUnit(row: BusinessRecord, materials: ReadonlyMap<string, BusinessRecord>): string | undefined {
  const own = materialText(row.unit), master = materialText(materials.get(materialText(row.material_id))?.unit)
  if (own && master && own !== master) return undefined
  return own || master || undefined
}
/** 单位分组数量，缺值/缺单位/负到货量均不发布部分结果；库存可保留负值。 */
export function materialUnitTotals(records: readonly MaterialDetail[], key: string,
  materials: ReadonlyMap<string, BusinessRecord>, allowNegative = false): readonly MaterialPoint[] | undefined {
  const groups = new Map<string, { value: number; records: MaterialDetail[] }>()
  for (const item of records) {
    const value = materialNumber(item.record[key]), unit = materialUnit(item.record, materials)
    if (value === undefined || !unit || !allowNegative && value < 0) return undefined
    const group = groups.get(unit) ?? { value: 0, records: [] }
    group.value += value; group.records.push(item); groups.set(unit, group)
    if (!Number.isFinite(group.value)) return undefined
  }
  return [...groups].map(([label, group]) => ({ label, value: Math.round(group.value * 10000) / 10000, records: group.records }))
}
