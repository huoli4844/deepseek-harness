/**
 * 岗位工作台投影响应解析：只校验 `/yuanshu-workbench/home?section=assistant` 的字段。
 *
 * 不生成展示文案，不把非法响应伪装成成功；缺失的可选字段保持 undefined。
 */
import type { WorkbenchEmployee, WorkbenchHomeSnapshot, WorkbenchItem, WorkbenchItemKind } from './model.ts'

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

/** 解析 employee 字段；任一部分不合法时忽略整个对象。 */
function parseEmployee(value: unknown): WorkbenchEmployee | undefined {
  const row = record(value)
  const tenantId = text(row?.tenantId)
  const userId = row?.userId
  if (tenantId === undefined || typeof userId !== 'number' || !Number.isSafeInteger(userId) || userId <= 0) return undefined
  return { tenantId, userId }
}

/** 解析单条风险或任务；关键字段缺失或类型不符时返回 undefined。 */
function parseItem(entry: unknown): WorkbenchItem | undefined {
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
 * 解析岗位工作台投影响应。
 * @param body - 未校验的响应 JSON。
 * @returns 合法快照；根对象、items 数组或任一条目非法时返回 undefined。
 */
export function parseWorkbenchHome(body: unknown): WorkbenchHomeSnapshot | undefined {
  const root = record(body)
  if (root === undefined || !Array.isArray(root.items)) return undefined
  const items: WorkbenchItem[] = []
  for (const entry of root.items) {
    const item = parseItem(entry)
    if (item === undefined) return undefined
    items.push(item)
  }
  const employee = parseEmployee(root.employee)
  return {
    name: typeof root.name === 'string' ? root.name : '',
    ...(employee === undefined ? {} : { employee }),
    items,
  }
}
