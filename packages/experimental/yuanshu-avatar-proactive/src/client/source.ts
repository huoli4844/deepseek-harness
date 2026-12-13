/** 本机提醒偏好和去重记录按后台核验的租户与员工分区。 */
import type { ReminderPreferences } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { History } from './model.ts'

const defaults: ReminderPreferences = { enabled: true, added: true, overdue: true, soon: true,
  speak: true, details: false, quiet: false, from: '22:00', to: '08:00' }

/** 存储损坏时回到默认关闭状态。 */
export function storageFor(account: string) {
  const key = `yuanshu.reminders.${account}`
  const ledger = `${key}.history`
  return {
    key,
    read() {
      try {
        const raw = localStorage.getItem(key)
        if (raw === null) return { ...defaults }
        const value = JSON.parse(raw) as ReminderPreferences | null
        if (value && Object.entries(defaults).every(([k, v]) => typeof value[k as keyof ReminderPreferences] === typeof v)
          && [value.from, value.to].every(time => /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(time))) return value
      } catch { /* 无效偏好不能开启播报。 */ }
      return { ...defaults, enabled: false, speak: false }
    },
    save(value: ReminderPreferences) {
      if (!value.enabled) localStorage.removeItem(ledger)
      localStorage.setItem(key, JSON.stringify(value))
    },
    history(now: number): History {
      const raw = localStorage.getItem(ledger)
      if (raw) {
        const h = JSON.parse(raw) as History
        if (Number.isFinite(h.since) && Array.isArray(h.seen) && h.seen.every(id => typeof id === 'string')) return h
      }
      return { since: now, seen: [] }
    },
    record(value: History) { localStorage.setItem(ledger, JSON.stringify(value)) },
  }
}
