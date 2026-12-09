/** 质量数据层：经宿主实时授权目录逐页读取云端数据，按来源独立降级；不直接访问数据库或依赖 React。 */
import { completeBusinessRows } from '../../shared/business-collection.ts'
import { BusinessReadError, queryBusinessResource, scopedBusinessRead } from '../../shared/business-read.ts'
import { QUALITY_RESOURCES, type QualityRead, type QualitySnapshot } from './model.ts'

/** 可注入读取器，验证权限拒绝及分页不完整时不发布局部统计。 */
export function createQualitySource(read = queryBusinessResource) {
  return async (signal: AbortSignal, publish?: (data: QualitySnapshot) => void): Promise<QualitySnapshot> => {
    const scoped = scopedBusinessRead(read)
    let snapshot: QualitySnapshot = { inspections: { state: 'loading' }, 'ncm-orders': { state: 'loading' },
      'quality-exceptions': { state: 'loading' }, arrivals: { state: 'loading' } }
    await Promise.all(QUALITY_RESOURCES.map(async (resource): Promise<void> => {
      const result = await (async (): Promise<QualityRead> => {
        try { return { state: 'ready', rows: await completeBusinessRows(resource, signal, scoped) } } catch (error) {
          signal.throwIfAborted()
          // 明细和接口信息仅写日志，不回传内容页。
          console.error('[yuanshu] quality read failed', resource, error)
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
