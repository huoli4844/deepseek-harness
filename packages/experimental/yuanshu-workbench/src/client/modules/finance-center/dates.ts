/** 财务日期转换：按北京时间确定图表统计月份。 */
export function financeMonth(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])(?:-\d{2})?/u.test(value) ? value.slice(0, 7) : undefined
}

export function financeMonths(now: Date): string[] {
  const current = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit' }).format(now)
  const [year = 0, m = 1] = current.split('-').map(Number)
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(Date.UTC(year, m - 12 + i, 1))
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
  })
}
