/** 质量数据层：经宿主实时授权目录逐页读取云端数据并读取当前员工身份，按来源独立降级；不依赖 React。 */
import { completeBusinessRows } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { BusinessReadError, queryBusinessResource, scopedBusinessRead } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { createIdentityRead, readCurrentEmployeeId } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { QUALITY_RESOURCES, type QualityIdentity, type QualityRead, type QualitySnapshot } from './model.ts'

/** 读取当前登录员工标识，供个人质量工作台筛选“我负责/我检验”的事项。 */
export const readQualityEmployeeId = readCurrentEmployeeId

/** 可注入读取器与身份读取器，验证权限拒绝、分页不完整与身份缺失时不发布个人待办。 */
export function createQualitySource(read = queryBusinessResource, readEmployeeId = readQualityEmployeeId) {
  const readIdentity = createIdentityRead(readEmployeeId, 'quality identity')
  return async (signal: AbortSignal, publish?: (data: QualitySnapshot) => void): Promise<QualitySnapshot> => {
    const scoped = scopedBusinessRead(read)
    let snapshot: QualitySnapshot = { inspections: { state: 'loading' }, 'ncm-orders': { state: 'loading' },
      'quality-exceptions': { state: 'loading' }, 'inspection-plans': { state: 'loading' }, arrivals: { state: 'loading' },
      identity: { state: 'loading' } }
    const identityTask = (async (): Promise<void> => {
      const identity = await readIdentity(signal)
      const result: QualityIdentity = identity.state === 'ready'
        ? { state: 'ready', userId: identity.userId } : { state: identity.state }
      signal.throwIfAborted()
      snapshot = { ...snapshot, identity: result }
      publish?.(snapshot)
    })()
    await Promise.all([identityTask, ...QUALITY_RESOURCES.map(async (resource): Promise<void> => {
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
    })])
    signal.throwIfAborted()
    return snapshot
  }
}
