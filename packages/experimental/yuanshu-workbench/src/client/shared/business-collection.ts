/** 完整读取授权业务集合；拒绝重复页、总数变化和截断，不依赖 React 或具体业务规则。 */
import { businessObject, queryBusinessResource } from './business-read.ts'

/** 保留正式接口字段，聚合阶段按业务语义逐项校验。 */
export type BusinessRecord = Readonly<Record<string, unknown>>

function collectionCount(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined
  const count = Number(value)
  return Number.isSafeInteger(count) && count >= 0 ? count : undefined
}

/** 首页确定总页数，后续最多两页并行；只有全量核对完成才发布统计集合。 */
export async function completeBusinessRows(resource: string, signal: AbortSignal,
  read = queryBusinessResource): Promise<readonly BusinessRecord[]> {
  const controller = new AbortController()
  const combined = AbortSignal.any([signal, controller.signal])
  const rows = new Map<string, BusinessRecord>()
  let expected: number | undefined
  const pageSize = 50
  const load = async (page: number) => {
    combined.throwIfAborted()
    const raw = await read(resource, { page: String(page), page_size: String(pageSize) }, combined)
    combined.throwIfAborted()
    if (!businessObject(raw) || !Array.isArray(raw.items)) throw new Error('Invalid business collection')
    const total = collectionCount(raw.total)
    if (total === undefined || expected !== undefined && total !== expected) throw new Error('Inconsistent business collection')
    expected = total
    const count = Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize))
    if (raw.items.length !== count) throw new Error('Incomplete business page')
    const result: BusinessRecord[] = []
    for (const row of raw.items) {
      if (!businessObject(row) || !['string', 'number'].includes(typeof row.id) || !String(row.id)) {
        throw new Error('Invalid business record')
      }
      result.push(row)
    }
    return result
  }
  const append = (items: readonly BusinessRecord[]) => {
    for (const row of items) {
      const key = String(row.id)
      if (rows.has(key)) throw new Error('Duplicate business record')
      rows.set(key, row)
    }
  }
  try {
    append(await load(1))
    const pages = Math.ceil((expected ?? 0) / pageSize)
    if (pages > 200) throw new Error('Business collection limit exceeded')
    for (let page = 2; page <= pages; page += 2) {
      const batch = await Promise.all(Array.from({ length: Math.min(2, pages - page + 1) }, (_, i) => load(page + i)))
      batch.forEach(append)
    }
    combined.throwIfAborted()
    if (rows.size !== expected) throw new Error('Incomplete business collection')
    return [...rows.values()]
  } catch (error) { controller.abort(); throw error }
}
