/** 财务与薪酬共用日期转换：按北京时间确定图表统计月份。 */

/**
 * 从日期字符串提取统计月份；格式无效时返回 undefined。
 * @param value - 待校验的日期字符串。
 * @returns YYYY-MM 月份，无法识别时返回 undefined。
 */
export function financeMonth(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])(?:-\d{2})?/u.test(value) ? value.slice(0, 7) : undefined
}

/**
 * 生成截至当前北京时间月份的最近十二个月份。
 * @param now - 当前时间。
 * @returns 按时间升序排列的 YYYY-MM 月份列表。
 */
export function financeMonths(now: Date): string[] {
  const current = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit' }).format(now)
  const [year = 0, m = 1] = current.split('-').map(Number)
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(Date.UTC(year, m - 12 + i, 1))
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
  })
}
