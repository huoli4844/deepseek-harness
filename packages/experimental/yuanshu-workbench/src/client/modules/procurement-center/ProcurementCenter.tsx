/** 采购中心容器：编排独立读取、检索与只读弹窗，不计算采购业务规则。 */
import { useEffect, useMemo, useState } from 'react'
import { Button, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { OrderSort, ProcurementQuery, ProcurementSnapshot } from './model.ts'
import { createProcurementSource } from './source.ts'
import { orderPage } from './viewmodel.ts'
import { ProcurementOverview } from './ProcurementOverview.tsx'
import { ProcurementDetails, ProcurementOrders, ProcurementSearch } from './ProcurementOrders.tsx'
import { createDashboardSource } from './dashboard-source.ts'
import { procurementDashboard } from './dashboard-viewmodel.ts'
import type { ProcurementDashboardData, ProcurementRecord, ProcurementPeriod } from './dashboard-model.ts'
import { ProcurementDashboard } from './ProcurementDashboard.tsx'
import { DashboardDetails } from './DashboardDetails.tsx'
import { SupplierInsights } from './SupplierInsights.tsx'
import { supplierInsights } from './supplier-insights-viewmodel.ts'
import { supplierInsightRecords } from './supplier-insights-source.ts'
import { emptyScoreFilter, type SupplierScoreFilter } from '../business-modules/supplier-viewmodel.ts'
import css from './procurement.module.css'

/** 在业务应用中展示采购主管的真实数据概览，来源可注入以验证降级与异步竞态。 */
export function ProcurementCenter({ t, source = createProcurementSource(), dashboardSource = createDashboardSource() }: {
  readonly t: WorkbenchT
  readonly dashboardSource?: ReturnType<typeof createDashboardSource>
  readonly source?: ReturnType<typeof createProcurementSource>
}) {
  const [period, setPeriod] = useState<ProcurementPeriod>('year')
  const [revision, setRevision] = useState(0)
  const [reader] = useState(source)
  const [boardReader] = useState(() => dashboardSource)
  const [tab, setTab] = useState<'overview' | 'orders'>('overview')
  const [board, setBoard] = useState<ProcurementDashboardData>()
  const [drill, setDrill] = useState<{ readonly title: string; readonly rows: readonly ProcurementRecord[] }>()
  const [supplierFilter, setSupplierFilter] = useState<SupplierScoreFilter>(emptyScoreFilter)
  useEffect(() => {
    const controller = new AbortController()
    setBoard(undefined); setDrill(undefined)
    void boardReader(controller.signal, setBoard).catch(() => {
      if (!controller.signal.aborted) setBoard(undefined)
    })
    return () => { controller.abort() }
  }, [boardReader, revision])
  const [keyword, setKeyword] = useState('')
  const [search, setSearch] = useState('')
  const [focus, setFocus] = useState<ProcurementQuery['focus']>('all')
  const [ledger, setLedger] = useState<ProcurementSnapshot['ledger']>()
  const [orders, setOrders] = useState<ProcurementSnapshot['orders']>()
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string>()
  const [sort, setSort] = useState<OrderSort>({ key: 'orderDate', direction: 'desc' })
  useEffect(() => {
    const controller = new AbortController()
    setLedger(undefined)
    void reader.ledger(controller.signal).then((result) => { if (!controller.signal.aborted) setLedger(result) })
    return () => { controller.abort() }
  }, [reader, revision])
  useEffect(() => {
    if (tab !== 'orders') return
    const controller = new AbortController()
    setOrders(undefined)
    setSelected(undefined)
    void reader.orders(search, controller.signal).then((result) => { if (!controller.signal.aborted) setOrders(result) })
    return () => { controller.abort() }
  }, [reader, revision, search, tab])
  const items = orders?.state === 'ready' ? orders.data.items : undefined
  const result = orderPage(items ?? [], focus, sort, page)
  const dashboard = useMemo(() => procurementDashboard(board, new Date(), period), [board, period])
  const supplierRecords = useMemo(() => supplierInsightRecords(board?.suppliers), [board])
  const suppliers = useMemo(() => supplierInsights(supplierRecords, supplierFilter), [supplierRecords, supplierFilter])
  const changeFocus = (next: ProcurementQuery['focus']) => { setFocus(next); setPage(1) }
  const submit = () => { setSearch(keyword.trim()); setPage(1); if (keyword.trim() === search) setRevision(value => value + 1) }
  return <div className={css.page}>
    <div className={css.toolbar}>
      <div className={css.links}>
        {tab === 'overview' && <select className={css.period} aria-label={t('purchaseBoard.period')} value={period}
          onChange={(event) => {
            const value = event.currentTarget.value
            if (value === 'year' || value === 'six-months') { setPeriod(value); setDrill(undefined) }
          }}>
          <option value="year">{t('purchaseBoard.year')}</option>
          <option value="six-months">{t('purchaseBoard.sixMonths')}</option>
        </select>}
        <Button size="sm" variant="toolbar" disabled={ledger === undefined || (tab === 'overview' ? board === undefined : orders === undefined)}
          aria-label={t('purchase.refresh')} title={t('purchase.refresh')} icon={<IconRefreshOutlineRegular size={16} />}
          onClick={() => { setRevision(value => value + 1) }} />
      </div>
    </div>
    <nav className={css.tabs} aria-label={t('purchase.nav')}>
      <Button size="sm" variant={tab === 'overview' ? 'outline' : 'toolbar'} aria-pressed={tab === 'overview'}
        onClick={() => { setTab('overview') }}>{t('purchaseBoard.overview')}</Button>
      <Button size="sm" variant={tab === 'orders' ? 'outline' : 'toolbar'} aria-pressed={tab === 'orders'}
        onClick={() => { setTab('orders') }}>{t('purchaseBoard.list')}</Button>
    </nav>
    <ProcurementOverview ledger={ledger} loading={!ledger} t={t} />
    {tab === 'overview' ? <div className={css.boardScroll}>
      <ProcurementDashboard model={dashboard} period={period} t={t}
        onDetails={(title, rows) => { setDrill({ title, rows }) }} />
      <SupplierInsights model={suppliers} filter={supplierFilter} onFilter={setSupplierFilter} />
    </div> : <>
      <ProcurementSearch t={t} keyword={keyword} onKeyword={setKeyword} focus={focus} onFocus={changeFocus}
        busy={!orders} onSearch={submit} onReset={() => { setKeyword(''); setSearch(''); changeFocus('all'); setRevision(value => value + 1) }} />
      <ProcurementOrders t={t} rows={result.items} page={result.page} pages={result.pages} total={result.total}
        sort={sort} loading={!orders} result={orders} onPage={setPage} onDetails={setSelected} onSort={(key) => {
          setSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' })); setPage(1)
        }} />
    </>}
    {drill && <DashboardDetails title={drill.title} records={drill.rows} t={t} onClose={() => { setDrill(undefined) }} />}
    <ProcurementDetails order={items?.find(row => row.id === selected)} t={t} onClose={() => { setSelected(undefined) }} />
  </div>
}
