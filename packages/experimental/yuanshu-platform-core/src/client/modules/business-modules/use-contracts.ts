/** 编排合同台账查询，不渲染页面。 */
import { useEffect, useState } from 'react'
import { fetchContractCatalog, fetchContractPage } from './contract-api.ts'
import type { ContractView } from './contract-project-model.ts'
import type { ContractFilters, ContractPage, ContractSort } from './contract-model.ts'
import { contractStats, nextContractSort, type ContractStats } from './contract-viewmodel.ts'
import { RECORD_PAGE_SIZE, recordPageCount } from './record-list-viewmodel.ts'

type RequestError = 'login' | 'denied' | 'failure'

function responseStatus(error: unknown): unknown {
  return error instanceof Error && 'status' in error ? error.status : undefined
}

function requestError(error: unknown): RequestError {
  switch (responseStatus(error)) {
    case 401: return 'login'
    case 403: return 'denied'
    default: return 'failure'
  }
}

/** 加载合同台账，任何筛选或排序变化都从第一页开始。 */
export function useContracts() {
  const [query, setQuery] = useState<{
    readonly view: ContractView
    readonly page: number
    readonly filters: ContractFilters
    readonly sort: ContractSort | undefined
  }>({ view: 'cards', page: 1, filters: { keyword: '' }, sort: undefined })
  const [retry, setRetry] = useState(0)
  const [queried, setQueried] = useState(false)
  const [result, setResult] = useState<ContractPage>()
  const [error, setError] = useState<RequestError>()
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!queried) return
    const controller = new AbortController()
    setLoading(true)
    setError(undefined)
    void fetchContractPage({ ...query, pageSize: RECORD_PAGE_SIZE }, controller.signal).then((data) => {
      if (controller.signal.aborted) return
      const lastPage = recordPageCount(data.total, data.pageSize)
      if (lastPage !== undefined && query.page > lastPage) {
        setQuery(previous => ({ ...previous, page: lastPage }))
        return
      }
      setResult(data)
      setLoading(false)
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      const kind = requestError(error)
      if (kind !== 'failure') setResult(undefined)
      setError(kind)
      setLoading(false)
    })
    return () => { controller.abort() }
  }, [query, retry, queried])

  const pageCount = recordPageCount(result?.total, result?.pageSize ?? RECORD_PAGE_SIZE)
  return {
    view: query.view,
    changeView: (view: ContractView) => {
      setResult(undefined)
      setQuery(previous => ({ ...previous, view, page: 1 }))
    },
    page: query.page, sort: query.sort, pageCount, loading, error, result, queried,
    search: (filters: ContractFilters) => {
      setQueried(true)
      setQuery(previous => ({ ...previous, filters, page: 1 }))
    },
    sortBy: (key: string) => {
      setQuery(previous => ({ ...previous, sort: nextContractSort(previous.sort, key), page: 1 }))
    },
    goToPage: (page: number) => {
      if (!Number.isSafeInteger(page) || page < 1 || page > (pageCount ?? 1)) return
      setQuery(previous => previous.page === page ? previous : { ...previous, page })
    },
    retry: () => { setRetry(value => value + 1) },
  }
}

/** 读取全量合同并聚合统计；不随列表筛选或排序变化，失败时静默降级。 */
export function useContractStats() {
  const [stats, setStats] = useState<ContractStats>()
  const [status, setStatus] = useState<'loading' | 'ready' | 'failure'>('loading')

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    void fetchContractCatalog(controller.signal).then((catalog) => {
      if (controller.signal.aborted) return
      setStats(contractStats(catalog.items, catalog.total, catalog.truncated, undefined, catalog.finance))
      setStatus('ready')
    }).catch(() => {
      if (controller.signal.aborted) return
      setStats(undefined)
      setStatus('failure')
    })
    return () => { controller.abort() }
  }, [])

  return { stats, status }
}
