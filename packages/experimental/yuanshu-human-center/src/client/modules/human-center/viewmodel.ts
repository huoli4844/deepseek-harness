/** 从员工生命周期概览生成结构、司龄和最近变更；缺少字段时保留明确空态。 */
import type { HrLifecycleOverview } from './lifecycle-source.ts'
import { buildHrMetricCards } from './lifecycle-viewmodel.ts'
import type { HumanBoard, HumanDistributionPoint, HumanEvent } from './model.ts'

const workforceLabels: Readonly<Record<string, string>> = {
  PROBATION: '试用期', REGULAR: '正式在职', CHANGING: '变动中', RESIGNING: '离职办理中',
}
const tenureLabels: Readonly<Record<string, string>> = {
  'under-1': '不足 1 年', '1-3': '1 至 3 年', '3-5': '3 至 5 年',
  '5-plus': '5 年及以上', 'not-started': '入职日期在未来', unknown: '入职日期未登记',
}
const statusLabels: Readonly<Record<string, string>> = {
  CANDIDATE: '候选人', OFFERED: '已录用', PENDING_ONBOARD: '待入职',
  PROBATION: '试用期', REGULAR: '正式在职', CHANGING: '变动中',
  RESIGNING: '离职办理中', TERMINATED: '已离职', CLOSED: '已关闭',
}

function object(value: unknown): object | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined
}

function array(value: unknown): readonly unknown[] | undefined {
  if (!Array.isArray(value)) return undefined
  const items: readonly unknown[] = value
  return items
}

function field(value: object, name: string): unknown {
  const result: unknown = Reflect.get(value, name)
  return result
}

function validCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function distribution(value: unknown, labels: Readonly<Record<string, string>>): readonly HumanDistributionPoint[] | undefined {
  const items = array(value)
  if (items === undefined) return undefined
  const counts = new Map<string, number>()
  for (const entry of items) {
    const row = object(entry)
    if (row === undefined) continue
    const status = field(row, 'status')
    const count = validCount(field(row, 'count'))
    if (typeof status === 'string' && count !== undefined && labels[status] !== undefined) counts.set(status, count)
  }
  return Object.entries(labels).map(([status, label]) => ({ label, count: counts.get(status) ?? 0 }))
}

function events(value: unknown, memberNames?: ReadonlyMap<number, string>): readonly HumanEvent[] | undefined {
  const parsed = parseEvents(value, memberNames)
  if (parsed === undefined) return undefined
  return parsed.slice(0, 6)
}

function parseEvents(value: unknown, memberNames?: ReadonlyMap<number, string>): readonly HumanEvent[] | undefined {
  const items = array(value)
  if (items === undefined) return undefined
  const parsed = new Map<number, HumanEvent>()
  for (const entry of items) {
    const row = object(entry)
    if (row === undefined) continue
    const id = validCount(field(row, 'id'))
    const employeeId = validCount(field(row, 'employee_id'))
    const status = field(row, 'status')
    const date = field(row, 'event_date')
    if (id === undefined || employeeId === undefined || typeof status !== 'string' || typeof date !== 'string') continue
    // 概览按时间倒序返回生命周期变更，同一员工首条即当前状态，其余为历史流转。
    if (parsed.has(employeeId)) continue
    const name = memberNames?.get(employeeId)
    parsed.set(employeeId, { id, employee: name === undefined || name === '' ? `员工 #${employeeId}` : name,
      employeeKey: String(employeeId), status: statusLabels[status] ?? status, date: date.slice(0, 16) })
  }
  return [...parsed.values()].sort((left, right) => right.date.localeCompare(left.date))
}

function eventTrend(value: unknown, memberNames?: ReadonlyMap<number, string>):
readonly { readonly date: string; readonly count: number }[] | undefined {
  const parsed = parseEvents(value, memberNames)
  if (parsed === undefined) return undefined
  const counts = new Map<string, number>()
  for (const event of parsed) {
    const date = event.date.slice(0, 10)
    counts.set(date, (counts.get(date) ?? 0) + 1)
  }
  return [...counts.entries()].sort(([left], [right]) => left.localeCompare(right))
    .map(([date, count]) => ({ date, count }))
}

/** 采用后台看板的阶段和司龄口径，不能从账号创建时间推断司龄；成员目录仅用于补充员工姓名。 */
export function humanBoard(raw: HrLifecycleOverview, memberNames?: ReadonlyMap<number, string>): HumanBoard {
  const overview = object(raw)
  const lifecycle = overview === undefined ? undefined : object(field(overview, 'lifecycle'))
  const rawEvents = lifecycle === undefined ? undefined : field(lifecycle, 'events')
  return {
    cards: buildHrMetricCards(raw),
    workforce: overview === undefined ? undefined : distribution(field(overview, 'stages'), workforceLabels),
    tenure: lifecycle === undefined ? undefined : distribution(field(lifecycle, 'tenure'), tenureLabels),
    events: lifecycle === undefined ? undefined : events(rawEvents, memberNames),
    eventTrend: lifecycle === undefined ? undefined : eventTrend(rawEvents, memberNames),
  }
}
