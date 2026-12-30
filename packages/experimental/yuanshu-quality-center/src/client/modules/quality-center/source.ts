/** 质量数据层：经宿主实时授权目录逐页读取云端数据并读取当前员工身份，按来源独立降级；不依赖 React。 */
import { businessObject, completeBusinessRows } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { BusinessReadError, queryBusinessResource, scopedBusinessRead } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { createIdentityRead, readCurrentEmployeeId } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { QUALITY_RESOURCES, type QualityDictionaries, type QualityDictionaryCode, type QualityIdentity,
  type QualityRead, type QualitySnapshot } from './model.ts'

const QUALITY_DICTIONARY_CODES: readonly QualityDictionaryCode[] = [
  'ss_inspection_type', 'shaoshi_status_131', 'shaoshi_status_76', 'ss_incoming_inspection_conclusion',
  'ss_nonconformance_status', 'ss_quality_severity', 'qwh_ncm_disposition_method', 'ss_ncm_defect_type',
  'ss_quality_exception_status', 'ss_quality_exception_category', 'shaoshi_inspection_status',
]

async function readQualityDictionary(code: QualityDictionaryCode,
  signal: AbortSignal): Promise<Readonly<Record<string, string>>> {
  if (typeof fetch !== 'function' || typeof localStorage === 'undefined') return {}
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) return {}
  try {
    const response = await fetch(`/yuanshu-workbench/dicts/${encodeURIComponent(code)}`, {
      signal, cache: 'no-store', headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
    })
    if (!response.ok) return {}
    const envelope: unknown = await response.json()
    const data = businessObject(envelope) && 'data' in envelope ? envelope.data : envelope
    const entries = Array.isArray(data) ? data : businessObject(data) && Array.isArray(data.items) ? data.items : []
    const labels: Record<string, string> = {}
    for (const entry of entries) {
      if (!businessObject(entry)) continue
      const value = entry.value, label = entry.label
      if ((typeof value === 'string' || typeof value === 'number') && typeof label === 'string' && label.trim() !== '') {
        labels[String(value)] = label
      }
    }
    return labels
  } catch {
    return {}
  }
}

async function loadQualityDictionaries(signal: AbortSignal): Promise<QualityDictionaries> {
  const entries = await Promise.all(QUALITY_DICTIONARY_CODES.map(async code =>
    [code, await readQualityDictionary(code, signal)] as const))
  return Object.fromEntries(entries) as QualityDictionaries
}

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
    const dictionaries = loadQualityDictionaries(signal)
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
    snapshot = { ...snapshot, dictionaries: await dictionaries }
    signal.throwIfAborted()
    return snapshot
  }
}
