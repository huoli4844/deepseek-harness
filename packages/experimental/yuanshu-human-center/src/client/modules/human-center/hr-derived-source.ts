/** 人力专题视图数据读取：复用人力单据分页接口，读取单资源完整集合供本地推导。 */
import { fetchHrRecordPage } from './hr-resource-source.ts'
import type { HrRecordRow } from './hr-resource-model.ts'

const PAGE_SIZE = 50
const MAX_PAGES = 20

/**
 * 分页读取一个资源的全部记录，避免专题视图只看到第一页。
 * @param resource - 人力单据资源标识。
 * @param signal - 取消信号。
 * @returns 该资源当前账号可见的全部记录。
 */
export async function fetchAllHrRecords(resource: string, signal: AbortSignal): Promise<readonly HrRecordRow[]> {
  const rows: HrRecordRow[] = []
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await fetchHrRecordPage(resource, { page, pageSize: PAGE_SIZE, status: '', keyword: '' }, signal)
    rows.push(...result.items)
    if (result.total !== undefined) {
      if (rows.length >= result.total || result.items.length === 0) return rows
    } else if (result.items.length < PAGE_SIZE) return rows
  }
  throw new Error(`人力单据数量超过专题视图上限：${resource}`)
}

/**
 * 按记录标识分页查找单条人力单据；后台未提供单条详情读取接口，因此按页扫描并在命中后停止。
 * @param resource - 人力单据资源标识。
 * @param id - 记录标识。
 * @param signal - 取消信号。
 * @returns 命中的记录；未找到时为 undefined。
 */
export async function findHrRecordById(resource: string, id: number | string,
  signal: AbortSignal): Promise<HrRecordRow | undefined> {
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await fetchHrRecordPage(resource, { page, pageSize: PAGE_SIZE, status: '', keyword: '' }, signal)
    const matched = result.items.find(row => String(row.id) === String(id))
    if (matched !== undefined) return matched
    if (result.total !== undefined) {
      if (page * PAGE_SIZE >= result.total || result.items.length === 0) return undefined
    } else if (result.items.length < PAGE_SIZE) return undefined
  }
  return undefined
}
