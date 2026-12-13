/** 管理分析期间的月份边界；纯函数，不读取设备时间或网络。 */
import type { ManagementPeriod } from './period-model.ts'

/** 返回选定自然期间的全部月份；无效月份不生成统计范围。 */
export function periodMonths(month: string, mode: ManagementPeriod = 'month'): string[] {
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/u.test(month)) return []
  const year = month.slice(0, 4), index = Number(month.slice(5))
  const start = mode === 'year' ? 1 : mode === 'half-year' ? index <= 6 ? 1 : 7 : index
  const count = mode === 'year' ? 12 : mode === 'half-year' ? 6 : 1
  return Array.from({ length: count }, (_, i) => `${year}-${String(start + i).padStart(2, '0')}`)
}

/** 仅接收有效业务月份，不猜测缺失日期。 */
export function periodContains(value: unknown, month: string, mode: ManagementPeriod = 'month'): boolean {
  return typeof value === 'string' && periodMonths(month, mode).includes(value)
}

/** 期间名称用于统计说明，保留自然年边界。 */
export function periodLabel(month: string, mode: ManagementPeriod = 'month'): string {
  return mode === 'month' ? month : `${month.slice(0, 4)} 年${mode === 'year' ? '全年' : Number(month.slice(5)) <= 6 ? '上半年' : '下半年'}`
}
