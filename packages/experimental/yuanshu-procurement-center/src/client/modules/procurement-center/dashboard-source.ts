/** 综合面板数据读取：经实时权限目录获取全租户列表及订单明细，不直连数据库。 */
import { completeBusinessRows as completeProcurementRows } from '../../shared/business-collection.ts'
import { boundedRead } from '../../shared/bounded-read.ts'
import type { ReadResult } from './model.ts'
import type { ProcurementDashboardData, ProcurementDictionaries, ProcurementDictionaryCode, ProcurementRecord } from './dashboard-model.ts'
import { procurementObject, ProcurementReadError, queryProcurement, scopedProcurementRead } from './source.ts'

export { completeBusinessRows as completeProcurementRows } from '../../shared/business-collection.ts'

const PROCUREMENT_DICTIONARY_CODES: readonly ProcurementDictionaryCode[] = ['ss_supplier_type', 'shaoshi_admission_status']

async function readProcurementDictionary(code: ProcurementDictionaryCode,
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
    const data = procurementObject(envelope) && 'data' in envelope ? envelope.data : envelope
    const entries = Array.isArray(data) ? data : procurementObject(data) && Array.isArray(data.items) ? data.items : []
    const labels: Record<string, string> = {}
    for (const entry of entries) {
      if (!procurementObject(entry)) continue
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

/** 读取采购中文字典；单个字典失败时返回空映射，由静态中文兜底。 */
export async function loadProcurementDictionaries(signal: AbortSignal): Promise<ProcurementDictionaries> {
  const [supplierType, admissionStatus] = await Promise.all(
    PROCUREMENT_DICTIONARY_CODES.map(code => readProcurementDictionary(code, signal)))
  return { ss_supplier_type: supplierType ?? {}, shaoshi_admission_status: admissionStatus ?? {} }
}

/** 封装读取降级，401/403保持明确受限状态。 */
export async function procurementResult<T>(work: () => Promise<T>): Promise<ReadResult<T>> {
  try { return { state: 'ready', data: await work() } } catch (error) {
    return { state: error instanceof ProcurementReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
  }
}

/** 八路并行读取订单详情；限定总调用数，拒绝发布部分明细统计。 */
async function orderDetails(rows: readonly ProcurementRecord[], signal: AbortSignal, read: typeof queryProcurement) {
  if (rows.length > 500) throw new Error('Procurement detail limit exceeded')
  return boundedRead(rows, 8, signal, async (row, _index, taskSignal) => {
    const raw = await read('purchase-orders/{id}', { id: String(row.id) }, taskSignal)
    if (!procurementObject(raw) || String(raw.id) !== String(row.id) || !Array.isArray(raw.items)) {
      throw new Error('Invalid purchase order detail')
    }
    return raw
  })
}

/** 创建可测试的数据源；全局看板不接受订单搜索条件，不批量遍历供应商资质接口。 */
export function createDashboardSource(read = queryProcurement) {
  return async (signal: AbortSignal, publish: (data: ProcurementDashboardData) => void): Promise<void> => {
    const scopedRead = scopedProcurementRead(read)
    let snapshot: ProcurementDashboardData = {}
    const update = (key: keyof ProcurementDashboardData, value: ReadResult<readonly ProcurementRecord[]>) => {
      signal.throwIfAborted()
      snapshot = { ...snapshot, [key]: value }
      publish(snapshot)
    }
    const orders = procurementResult(() => completeProcurementRows('purchase-orders', signal, scopedRead))
      .then(async (result) => {
        update('orders', result)
        const details = result.state === 'ready'
          ? await procurementResult(() => orderDetails(result.data, signal, scopedRead)) : result
        update('details', details)
      })
    const dictionaries = loadProcurementDictionaries(signal)
    // 报价单与请购、比价同属寻源集合，接口目录已声明分页参数，读失败按区域独立降级。
    await Promise.all([orders, ...(['requisitions', 'comparisons', 'quotations', 'arrivals', 'suppliers'] as const).map(async (resource) => {
      const result = await procurementResult(() => completeProcurementRows(resource, signal, scopedRead))
      update(resource, result)
    }), dictionaries])
    signal.throwIfAborted()
    snapshot = { ...snapshot, dictionaries: await dictionaries }
    publish(snapshot)
  }
}
