/** 批量表格纯视图逻辑；全量校验与排序先于分页，不依赖网络或 React。 */
import batchTemplate from '../../../business-forms/templates/batch-import.v1.json' with { type: 'json' }
import { importContent, importProblems, ImportError, type ImportView } from '../../../business-forms/batch-import.ts'
import type { batchImportZh } from './batch-import-locales.ts'

/** 排序只影响显示顺序，保留稳定源行标识与分页大小。 */
export function importPage(view: ImportView, page: number, sort: { readonly key: string; readonly direction: 'asc' | 'desc' }) {
  const rows = [...view.rows].sort((a, b) => {
    const left = sort.key === 'row' ? a.sourceRow : importContent(view, a)[sort.key] ?? ''
    const right = sort.key === 'row' ? b.sourceRow : importContent(view, b)[sort.key] ?? ''
    const compare = typeof left === 'number' && typeof right === 'number' ? left - right
      : String(left).localeCompare(String(right), 'zh-CN', { numeric: true })
    return sort.direction === 'asc' ? compare : -compare
  })
  const pages = Math.max(1, Math.ceil(rows.length / batchTemplate.pageSize)), selected = Math.min(Math.max(page, 1), pages)
  const start = Math.floor((selected - 1) / 10) * 10 + 1
  return { rows: rows.slice((selected - 1) * batchTemplate.pageSize, selected * batchTemplate.pageSize), pages, page: selected,
    pageNumbers: Array.from({ length: Math.min(10, pages - start + 1) }, (_, index) => start + index),
    problems: importProblems(view, view.rows) }
}
/** 只展示安全的业务错误文本，内部诊断仍保留在宿主日志。 */
export function importFailureDetail(detail: string | undefined): string {
  if (!detail || detail.length > 500 || /[<>\p{Cc}]/u.test(detail)
    || /(?:https?:\/\/|\bbearer\b|\bSQLSTATE\b|\bpanic:)/iu.test(detail)) return ''
  return detail
}
/** 将相同的后端失败原因归并，优先显示行号与可安全展示的服务端说明。 */
export function importFailureReasons(rows: ImportView['rows']) {
  const grouped = new Map<string, { count: number; rows: number[] }>()
  for (const row of rows) {
    if (row.state !== 'failed') continue
    const reason = importFailureDetail(row.error)
    const group = grouped.get(reason) ?? { count: 0, rows: [] }
    group.count++
    if (group.rows.length < 5) group.rows.push(row.sourceRow)
    grouped.set(reason, group)
  }
  return [...grouped.entries()].map(([reason, value]) => ({ reason, ...value }))
    .sort((left, right) => right.count - left.count || left.reason.localeCompare(right.reason))
}
/** 错误码本地化，屏蔽原始接口诊断。 */
export function importErrorKey(error: unknown): keyof typeof batchImportZh {
  const key = error instanceof ImportError ? error.key : ''
  const keys = ['access', 'changed', 'large', 'format', 'formula', 'validation', 'locked', 'cache', 'busy', 'empty', 'mapping', 'group'] as const
  const matched = keys.find(item => item === key)
  return matched ? `batch.error.${matched}` : 'batch.error.generic'
}
