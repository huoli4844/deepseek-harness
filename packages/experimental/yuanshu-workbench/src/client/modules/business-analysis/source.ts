/** 复用宿主已有的授权项目财务投影；不在客户端直连后台。 */
import { HISTORY_KEYS, type History } from './model.ts'
import { readCeoFinance } from '../header-metrics/source.ts'
import type { OperatingSnapshot, PortfolioSnapshot } from './model.ts'

/** 读取当前员工与租户范围内的项目组合快照。 */
export async function loadPortfolio(signal: AbortSignal): Promise<PortfolioSnapshot> {
  return readCeoFinance(signal)
}

/** 宿主按员工权限返回其他运营模块的真实记录数。 */
export async function loadOperating(signal: AbortSignal): Promise<OperatingSnapshot | undefined> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) return undefined
  try {
    const response = await fetch('/yuanshu-workbench/business-analysis', {
      headers: { authorization: `Bearer ${token}`,
        'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' }, signal,
    })
    if (!response.ok) return undefined
    const raw: unknown = await response.json()
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
    const data = raw as Record<string, unknown>
    const readCount = (key: string): number | undefined => {
      const value = data[key]
      return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
    }
    const taskRecords = readCount('taskRecords'), riskRecords = readCount('riskRecords')
    const userRecords = readCount('userRecords'), inventoryRecords = readCount('inventoryRecords')
    const months = Array.isArray(data.salesMonths) ? data.salesMonths.flatMap((row: unknown) => {
      if (!row || typeof row !== 'object' || !('month' in row) || !('amount' in row)
        || typeof row.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/u.test(row.month)
        || typeof row.amount !== 'number' || !Number.isFinite(row.amount) || row.amount < 0) return []
      return [{ month: row.month, amount: row.amount }]
    }) : []
    const domains = Object.fromEntries((['customerRecords', 'missingContacts', 'supplierRecords', 'materialRecords', 'workCenters', 'pendingSuppliers'] as const)
      .flatMap((key) => {
        const value = readCount(key)
        return value === undefined ? [] : [[key, value]]
      }))
    return { ...domains, ...(months.length === 6 ? { salesMonths: months } : {}), ...(taskRecords === undefined ? {} : { taskRecords }),
      ...(riskRecords === undefined ? {} : { riskRecords }),
      ...(userRecords === undefined ? {} : { userRecords }),
      ...(inventoryRecords === undefined ? {} : { inventoryRecords }) }
  } catch { return undefined }
}

/** 从宿主读取当前租户的月度汇总，校验金额和月份后交给图表。 */
export async function loadHistory(signal: AbortSignal): Promise<History> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) return {}
  const response = await fetch('/yuanshu-workbench/business-analysis?section=history', {
    headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' }, signal,
  })
  if (!response.ok) return {}
  const data: unknown = await response.json()
  const history: History = {}
  if (!data || typeof data !== 'object') return history
  for (const key of HISTORY_KEYS) {
    const item: unknown = Reflect.get(data, key)
    if (!item || typeof item !== 'object' || !('months' in item) || !item.months || typeof item.months !== 'object'
      || Array.isArray(item.months) || !('excluded' in item) || typeof item.excluded !== 'number'
      || !Number.isSafeInteger(item.excluded) || item.excluded < 0) continue
    const values: Record<string, unknown> = { ...item.months }
    const months: Record<string, number> = {}
    for (const [month, value] of Object.entries(values)) {
      if (/^\d{4}-(0[1-9]|1[0-2])$/u.test(month) && typeof value === 'number' && Number.isFinite(value)) months[month] = value
    }
    if (Object.keys(months).length === Object.keys(values).length) history[key] = { months, excluded: item.excluded }
  }
  return history
}
