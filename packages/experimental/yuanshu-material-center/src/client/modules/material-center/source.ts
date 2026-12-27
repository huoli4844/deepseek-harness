/** 物资中心只读数据层：复用宿主权限与完整分页校验，不直连云端数据库或依赖 React。 */
import { completeBusinessRows } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { businessObject, BusinessReadError, queryBusinessResource, scopedBusinessRead } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { MATERIAL_RESOURCES, type MaterialRead, type MaterialSnapshot } from './model.ts'

/** 非分页分类接口一次读取；总数与实际条数不一致时拒绝截断结果。 */
async function categories(signal: AbortSignal, read: typeof queryBusinessResource) {
  const data = await read('material-categories', {}, signal)
  if (!businessObject(data) || !Array.isArray(data.items)
    || typeof data.total !== 'number' || !Number.isSafeInteger(data.total) || data.items.length !== data.total) {
    throw new Error('Incomplete material categories')
  }
  const ids = new Set<string>()
  return data.items.map((row: unknown) => {
    if (!businessObject(row) || !['string', 'number'].includes(typeof row.id) || !String(row.id) || ids.has(String(row.id))) {
      throw new Error('Invalid material category')
    }
    ids.add(String(row.id)); return row
  })
}
/** 一次读取绑定同一员工与租户，独立失败不污染其他面板；可注入 fake 验证读取。 */
export function createMaterialCenterSource(read = queryBusinessResource) {
  return async (signal: AbortSignal, publish?: (data: MaterialSnapshot) => void): Promise<MaterialSnapshot> => {
    const scoped = scopedBusinessRead(read)
    let snapshot: MaterialSnapshot = { materials: { state: 'loading' }, 'material-categories': { state: 'loading' },
      inventory: { state: 'loading' }, arrivals: { state: 'loading' }, 'stock-checks': { state: 'loading' } }
    await Promise.all(MATERIAL_RESOURCES.map(async (resource): Promise<void> => {
      const result = await (async (): Promise<MaterialRead> => {
        try {
          signal.throwIfAborted()
          const rows = resource === 'material-categories' ? await categories(signal, scoped)
            : await completeBusinessRows(resource, signal, scoped)
          signal.throwIfAborted()
          return { state: 'ready', rows }
        } catch (error) {
          signal.throwIfAborted()
          console.error('[yuanshu] material center read failed', resource, error)
          return { state: error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
        }
      })()
      signal.throwIfAborted()
      snapshot = { ...snapshot, [resource]: result }
      publish?.(snapshot)
    }))
    signal.throwIfAborted()
    return snapshot
  }
}
