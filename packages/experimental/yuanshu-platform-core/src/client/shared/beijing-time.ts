/**
 * 北京时间格式化能力。
 * 只转换带明确时区的时间戳，不依赖设备时区或界面语言。
 */
const beijingDateTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

/** 将带时区的 ISO 时间戳转换为北京时间。 */
export function formatBeijingDateTime(value: string | undefined): string | undefined {
  if (value === undefined || !/(?:Z|[+-]\d{2}:\d{2})$/iu.test(value)) return undefined
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? beijingDateTime.format(timestamp) : undefined
}
