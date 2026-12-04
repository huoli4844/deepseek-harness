/** 财务中心数据层：复用已有授权项目读取和实时目录中的单据集合。 */
import { loadBudgetPortfolio } from '../business-modules/budget-api.ts'
import { completeBusinessRows } from '../../shared/business-collection.ts'
import { BusinessReadError, queryBusinessResource, scopedBusinessRead } from '../../shared/business-read.ts'
import type { FinanceRead, FinanceSnapshot } from './model.ts'

/** 各数据源独立降级；任何一个接口失败不掩盖其他数据。 */
export function createFinanceSource(deps: {
  readonly projects?: typeof loadBudgetPortfolio
  readonly read?: typeof queryBusinessResource
} = {}) {
  return async (signal: AbortSignal): Promise<FinanceSnapshot> => {
    const read = scopedBusinessRead(deps.read)
    const safe = async <T>(run: () => Promise<readonly T[]>): Promise<FinanceRead<T>> => {
      try { return { state: 'ready', rows: await run() } } catch (error) {
        signal.throwIfAborted()
        console.error('[yuanshu] finance read failed', error)
        return { state: error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
      }
    }
    const [projects, contracts, invoices, requests] = await Promise.all([
      safe(() => (deps.projects ?? loadBudgetPortfolio)(signal)),
      safe(() => completeBusinessRows('contracts', signal, read)),
      safe(() => completeBusinessRows('invoices', signal, read)),
      safe(() => completeBusinessRows('payment-requests', signal, read)),
    ])
    signal.throwIfAborted()
    return { projects, contracts, invoices, requests }
  }
}
