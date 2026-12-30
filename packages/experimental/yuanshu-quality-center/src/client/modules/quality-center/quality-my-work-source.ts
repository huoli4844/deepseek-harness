/**
 * 质量待办「我的工作」数据源：只读取个人待办涉及的检验记录、不合格品单、质量异常与身份，
 * 不加载检验计划、到货批次与字典，减少摘要加载的请求数量。
 */
import {
  BusinessReadError,
  completeBusinessRows,
  createIdentityRead,
  queryBusinessResource,
  scopedBusinessRead,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityIdentity, QualityRead, QualitySnapshot } from './model.ts'
import { readQualityEmployeeId } from './source.ts'

const MINE_RESOURCES = ['inspections', 'ncm-orders', 'quality-exceptions'] as const
type MineResource = typeof MINE_RESOURCES[number]

/** 质量待办贡献数据源读取函数。 */
export type QualityMyWorkSource = (signal: AbortSignal) => Promise<QualitySnapshot>

/**
 * 创建质量待办轻量数据源；可注入业务读取函数与员工身份读取器用于离线验证。
 * @param read - 业务资源读取实现。
 * @param readEmployeeId - 当前员工标识读取实现。
 * @returns 返回仅含个人待办相关资源的质量快照；字典为空由静态中文兜底。
 */
export function createQualityMyWorkSource(
  read: typeof queryBusinessResource = queryBusinessResource,
  readEmployeeId: (signal: AbortSignal) => Promise<number> = readQualityEmployeeId,
): QualityMyWorkSource {
  const readIdentity = createIdentityRead(readEmployeeId, 'quality my-work identity')
  return async (signal: AbortSignal): Promise<QualitySnapshot> => {
    const scoped = scopedBusinessRead(read)
    const identityTask = readIdentity(signal).then((identity): QualityIdentity => (
      identity.state === 'ready' ? { state: 'ready', userId: identity.userId } : { state: identity.state }
    ))
    const entries = await Promise.all(MINE_RESOURCES.map(async (resource) => {
      try {
        return [resource, { state: 'ready', rows: await completeBusinessRows(resource, signal, scoped) }] as const
      } catch (error) {
        signal.throwIfAborted()
        return [resource, {
          state: error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure',
        }] as const
      }
    }))
    const identity = await identityTask
    signal.throwIfAborted()
    const map = Object.fromEntries(entries) as Record<MineResource, QualityRead>
    return {
      inspections: map.inspections,
      'ncm-orders': map['ncm-orders'],
      'quality-exceptions': map['quality-exceptions'],
      'inspection-plans': { state: 'ready', rows: [] },
      arrivals: { state: 'ready', rows: [] },
      identity,
    }
  }
}
