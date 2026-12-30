/**
 * 财务待办「我的工作」数据源：只读取付款申请与发票两个单据集合，
 * 不加载项目预算成本矩阵、合同、工资明细与字典，避免摘要加载触发数百次请求。
 */
import {
  BusinessReadError,
  completeBusinessRows,
  queryBusinessResource,
  scopedBusinessRead,
  type BusinessRecord,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceRead, FinanceSnapshot } from './model.ts'

const MINE_RESOURCES = ['payment-requests', 'invoices'] as const

/** 财务待办贡献数据源读取函数。 */
export type FinanceMyWorkSource = (signal: AbortSignal) => Promise<FinanceSnapshot>

/**
 * 创建财务待办轻量数据源；可注入业务读取函数用于离线验证。
 * @param read - 业务资源读取实现。
 * @returns 返回仅含付款申请、发票与空项目/合同占位的财务快照。
 */
export function createFinanceMyWorkSource(
  read: typeof queryBusinessResource = queryBusinessResource,
): FinanceMyWorkSource {
  return async (signal: AbortSignal): Promise<FinanceSnapshot> => {
    const scoped = scopedBusinessRead(read)
    const load = async (resource: string): Promise<FinanceRead<BusinessRecord>> => {
      try {
        return { state: 'ready', rows: await completeBusinessRows(resource, signal, scoped) }
      } catch (error) {
        signal.throwIfAborted()
        return { state: error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
      }
    }
    const [paymentRequests, invoices] = await Promise.all([
      load(MINE_RESOURCES[0]),
      load(MINE_RESOURCES[1]),
    ])
    signal.throwIfAborted()
    return {
      projects: { state: 'ready', rows: [] },
      contracts: { state: 'ready', rows: [] },
      invoices,
      requests: paymentRequests,
    }
  }
}
