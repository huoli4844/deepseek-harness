/** 按员工给出的编号分页读取候选，只保留试查需要的定位信息。 */
import { request } from '../../source.ts'

const pageSize = 10

export async function searchControlledDocuments(keyword: string, page: number, signal: AbortSignal) {
  if (!keyword.trim() || !Number.isSafeInteger(page) || page < 1) throw new Error('invalid')
  const query = new URLSearchParams({ keyword: keyword.trim(), page: String(page), page_size: String(pageSize) })
  const data = await request('controlled-documents?' + query.toString(), signal)
  if (!data || typeof data !== 'object') throw new Error('schema')
  const { items, total } = data as Record<string, unknown>
  if (!Array.isArray(items) || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) throw new Error('schema')
  const rows = items.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('schema')
    const { id, code, name } = item as Record<string, unknown>
    const key = typeof id === 'number' && Number.isSafeInteger(id) ? String(id) : id
    if (typeof key !== 'string' || !/^[1-9]\d*$/u.test(key) || typeof code !== 'string' || !code.trim() || typeof name !== 'string') {
      throw new Error('schema')
    }
    return { id: key, code, name }
  })
  return { rows, page, more: page * pageSize < total }
}
