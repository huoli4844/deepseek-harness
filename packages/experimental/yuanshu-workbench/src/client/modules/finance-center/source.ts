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
  return async (signal: AbortSignal, publish?: (data: FinanceSnapshot) => void): Promise<FinanceSnapshot> => {
    const read = scopedBusinessRead(deps.read)
    const safe = async <T>(run: () => Promise<readonly T[]>): Promise<FinanceRead<T>> => {
      try { return { state: 'ready', rows: await run() } } catch (error) {
        signal.throwIfAborted()
        console.error('[yuanshu] finance read failed', error)
        return { state: error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
      }
    }
    let snapshot: FinanceSnapshot = { projects: { state: 'loading' }, contracts: { state: 'loading' },
      invoices: { state: 'loading' }, requests: { state: 'loading' } }
    const update = <K extends keyof FinanceSnapshot>(key: K, value: FinanceSnapshot[K]) => {
      signal.throwIfAborted()
      snapshot = { ...snapshot, [key]: value }
      publish?.(snapshot)
    }
    await Promise.all([
      safe(() => (deps.projects ?? loadBudgetPortfolio)(signal)).then((value) => { update('projects', value) }),
      safe(() => completeBusinessRows('contracts', signal, read)).then((value) => { update('contracts', value) }),
      safe(() => completeBusinessRows('invoices', signal, read)).then((value) => { update('invoices', value) }),
      safe(() => completeBusinessRows('payment-requests', signal, read)).then((value) => { update('requests', value) }),
    ])
    signal.throwIfAborted()
    return snapshot
  }
}
