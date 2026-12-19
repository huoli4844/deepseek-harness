/**
 * 工作台日程投影响应解析：校验 `section=calendar` 的 rows 与 `section=assistant` 的 items。
 *
 * 只做字段校验与缺省保留，不生成展示文案，也不把非法响应伪装成成功。
 */
import type { WorkbenchCalendarItem, WorkbenchCalendarMilestone, WorkbenchItemKind } from './model.ts'

/** 宽松读取非空对象，不信任外部响应结构。 */
function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

/** 读取非空字符串并裁剪首尾空白。 */
function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/** 校验事项类别。 */
function parseKind(value: unknown): WorkbenchItemKind | undefined {
  return value === 'risk' || value === 'task' ? value : undefined
}

/**
 * 解析里程碑投影；要求 rows 数组存在且每行标题与详情均为字符串。
 * @param body - 未校验的响应 JSON。
 * @returns 里程碑行，`detail` 保留宿主原始文本；响应结构非法时返回 undefined。
 */
export function parseCalendarRows(body: unknown): readonly WorkbenchCalendarMilestone[] | undefined {
  const root = record(body)
  if (root === undefined || !Array.isArray(root.rows)) return undefined
  const rows: WorkbenchCalendarMilestone[] = []
  for (const entry of root.rows) {
    const row = record(entry)
    const title = text(row?.title)
    const detail = row?.detail
    if (title === undefined || typeof detail !== 'string') return undefined
    rows.push({ title, detail })
  }
  return rows
}

/** 解析单条风险或任务；关键字段缺失或类型不符时返回 undefined。 */
function parseItem(entry: unknown): WorkbenchCalendarItem | undefined {
  const row = record(entry)
  if (row === undefined) return undefined
  const kind = parseKind(row.kind)
  const id = row.id
  const title = text(row.title)
  if (kind === undefined || title === undefined || typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) {
    return undefined
  }
  const item: {
    kind: WorkbenchItemKind
    id: number
    title: string
    code?: string
    project?: string
    owner?: string
    deadline?: string
    status?: string
  } = { kind, id, title }
  for (const key of ['code', 'project', 'owner', 'deadline', 'status'] as const) {
    const value = text(row[key])
    if (value !== undefined) item[key] = value
  }
  return item
}

/**
 * 解析风险与任务投影；要求 items 数组存在且每个条目字段合法。
 * @param body - 未校验的响应 JSON。
 * @returns 风险与任务条目；根对象、items 数组或任一条目非法时返回 undefined。
 */
export function parseAssistantItems(body: unknown): readonly WorkbenchCalendarItem[] | undefined {
  const root = record(body)
  if (root === undefined || !Array.isArray(root.items)) return undefined
  const items: WorkbenchCalendarItem[] = []
  for (const entry of root.items) {
    const item = parseItem(entry)
    if (item === undefined) return undefined
    items.push(item)
  }
  return items
}
