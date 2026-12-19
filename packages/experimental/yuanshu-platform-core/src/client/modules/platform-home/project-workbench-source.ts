/** 项目管理工作台的受控文档读取入口；经资料库同源代理读取，不直连后台或依赖 React。 */
import { projectEnvelope } from './project-management-source.ts'
import type { ControlledDocumentRow, ControlledDocumentsResult } from './project-workbench-model.ts'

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
