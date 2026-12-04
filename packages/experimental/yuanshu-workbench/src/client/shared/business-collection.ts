/** 完整读取授权业务集合；拒绝重复页、总数变化和截断，不依赖 React 或具体业务规则。 */
import { businessObject, queryBusinessResource } from './business-read.ts'

/** 保留正式接口字段，聚合阶段按业务语义逐项校验。 */
export type BusinessRecord = Readonly<Record<string, unknown>>

function collectionCount(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined
  const count = Number(value)
  return Number.isSafeInteger(count) && count >= 0 ? count : undefined
}

/** 全量分页读取，目录代理每次最多五十条，重复页或总数变化视为失败。 */
export async function completeBusinessRows(resource: string, signal: AbortSignal,
  read = queryBusinessResource): Promise<readonly BusinessRecord[]> {
  const rows = new Map<string, BusinessRecord>()
  let expected: number | undefined
  for (let page = 1; page <= 200; page++) {
    signal.throwIfAborted()
    const raw = await read(resource, { page: String(page), page_size: '50' }, signal)
    if (!businessObject(raw) || !Array.isArray(raw.items)) throw new Error('Invalid business collection')
    const total = collectionCount(raw.total)
    if (total === undefined || expected !== undefined && total !== expected) throw new Error('Inconsistent business collection')
    expected = total
    const before = rows.size
    for (const row of raw.items) {
      if (!businessObject(row) || !['string', 'number'].includes(typeof row.id) || !String(row.id)) {
        throw new Error('Invalid business record')
      }
      rows.set(String(row.id), row)
    }
    if (rows.size === total) return [...rows.values()]
    if (rows.size > total || rows.size === before) throw new Error('Incomplete business collection')
  }
  throw new Error('Business collection limit exceeded')
}
