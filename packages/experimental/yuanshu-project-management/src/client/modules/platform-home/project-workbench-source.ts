/** 项目管理工作台的受控文档与设备工时读取入口；经同源代理读取，不直连后台或依赖 React。 */
import { projectEnvelope } from './project-management-source.ts'
import type {
  ControlledDocumentRow, ControlledDocumentsResult, EquipmentHoursItem, EquipmentHoursResult,
} from './project-workbench-model.ts'

/** 受控文档每页条数，与接口分页参数和页码计算保持一致。 */
export const CONTROLLED_DOCUMENTS_PAGE_SIZE = 20

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function identifier(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value)
  return typeof value === 'string' && /^[1-9]\d*$/u.test(value) ? value : undefined
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

function scalarText(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return text(value)
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/**
 * 按关键字与页码读取受控文档；仅读取已核实的 id、code、name 与 total 字段。
 * @param keyword - 关键字查询，空白时不提交关键字筛选。
 * @param page - 从 1 开始的页码。
 * @param signal - 请求取消信号。
 * @returns 只保留编号与名称的行；响应结构不符时返回错误而不是猜测字段。
 */
export async function loadControlledDocuments(keyword: string, page: number, signal: AbortSignal): Promise<ControlledDocumentsResult> {
  const query = new URLSearchParams({ page: String(page), page_size: String(CONTROLLED_DOCUMENTS_PAGE_SIZE) })
  const trimmed = keyword.trim()
  if (trimmed !== '') query.set('keyword', trimmed)
  try {
    const data = await projectEnvelope(`/yuanshu-doclib/controlled-documents?${query.toString()}`, signal)
    const pageRecord = record(data)
    if (pageRecord === undefined || !Array.isArray(pageRecord.items)) {
      return { rows: [], error: '受控文档返回格式不正确，暂无法展示。' }
    }
    const rows: ControlledDocumentRow[] = []
    for (const item of pageRecord.items) {
      const row = record(item)
      const id = identifier(row?.id)
      const code = text(row?.code)
      const name = text(row?.name)
      if (id === undefined || code === undefined || name === undefined) {
        return { rows: [], error: '受控文档返回格式不正确，暂无法展示。' }
      }
      rows.push({ id, code, name })
    }
    const totalValue = pageRecord.total
    const total = typeof totalValue === 'number' && Number.isSafeInteger(totalValue) && totalValue >= 0 ? totalValue : undefined
    return { rows, total }
  } catch (error) {
    if (signal.aborted) return { rows: [] }
    return { rows: [], error: error instanceof Error ? error.message : '受控文档加载失败，请重试。' }
  }
}

/**
 * 按项目读取设备工时记录；仅映射接口正式字段，字段缺失保持空值，不补造记录。
 * @param code - 当前项目编码。
 * @param signal - 请求取消信号。
 * @returns 设备工时记录列表；响应结构不符时返回错误而不是猜测字段。
 */
export async function loadProjectEquipmentHours(code: string, signal: AbortSignal): Promise<EquipmentHoursResult> {
  try {
    const data = await projectEnvelope(`/yuanshu-workbench/projects/${encodeURIComponent(code)}/equipment-hours`, signal)
    const pageRecord = record(data)
    if (pageRecord === undefined || !Array.isArray(pageRecord.items)) {
      return { items: [], error: '设备工时返回格式不正确，暂无法展示。' }
    }
    const items: EquipmentHoursItem[] = []
    for (const [index, value] of pageRecord.items.entries()) {
      const item = record(value)
      if (item === undefined) continue
      items.push({
        id: identifier(item.id) ?? String(index),
        ...(scalarText(item.equipment_id) === undefined ? {} : { equipmentId: scalarText(item.equipment_id) }),
        ...(scalarText(item.step_id) === undefined ? {} : { stepId: scalarText(item.step_id) }),
        ...(text(item.start) === undefined ? {} : { start: text(item.start) }),
        ...(text(item.end) === undefined ? {} : { end: text(item.end) }),
        ...(finiteNumber(item.minutes) === undefined ? {} : { minutes: finiteNumber(item.minutes) }),
        ...(text(item.reason) === undefined ? {} : { reason: text(item.reason) }),
      })
    }
    const totalValue = pageRecord.total
    const total = typeof totalValue === 'number' && Number.isSafeInteger(totalValue) && totalValue >= 0 ? totalValue : undefined
    return { items, ...(total === undefined ? {} : { total }) }
  } catch (error) {
    if (signal.aborted) return { items: [] }
    return { items: [], error: error instanceof Error ? error.message : '设备工时加载失败，请重试。' }
  }
}
