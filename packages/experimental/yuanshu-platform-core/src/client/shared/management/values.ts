/** 管理分析的标量校验；保留未知值，不猜测对象、编号或金额含义。 */
/** 只接收合法的正整数业务标识。 */
export function managementId(value: unknown): string | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[1-9]\d*$/u.test(value))) return undefined
  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? String(id) : undefined
}
/** 带明确时区的时间转换为北京时间，业务日期保留原值。 */
export function managementDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/u.test(value)) return undefined
  if (!/(?:Z|[+-]\d{2}:\d{2})$/u.test(value)) return value.slice(0, 10)
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return undefined
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

/** 将明确以元表示的非负金额解析为分，拒绝空值、超精度及非数值。 */
export function managementMoneyCents(value: unknown): bigint | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const match = /^(\d+)(?:\.(\d{1,2}))?$/u.exec(String(value))
  if (!match) return undefined
  return BigInt((match[1] ?? '') + (match[2] ?? '').padEnd(2, '0'))
}
