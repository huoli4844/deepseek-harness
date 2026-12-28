/** 日期与工时校验的界面计算，不依赖 React 或请求。 */

/** 工时分类代码与后台契约保持一致。 */
export const laborTypes = ['direct', 'indirect', 'meeting', 'overtime', 'training'] as const

/** 转换北京时间的自然日期。 */
export function beijingDate(date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(date)
}

/** 天数移动在日历日期上进行，避免设备时区改变结果。 */
export function moveDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** 归一化到这一自然周的周一。 */
export function weekStart(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  if (!Number.isFinite(date.getTime())) return weekStart(beijingDate())
  return moveDate(value, -((date.getUTCDay() + 6) % 7))
}

/** 校验输入的工时精度和上限。 */
export function validLaborHours(value: string): boolean {
  return /^\d{1,3}(?:\.\d{1,2})?$/u.test(value) && Number(value) > 0
}

/** 将写入错误映射为界面文案键。 */
export function registrationWriteError(error: unknown) {
  const status = error instanceof Error && 'status' in error ? error.status : undefined
  if (status === 401 || status === 403) return 'registration.writeAuth'
  if (status === 409) return 'registration.conflict'
  return 'registration.writeError'
}
