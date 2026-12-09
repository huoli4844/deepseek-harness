/** 采购中心容器：编排综合面板读取、期间切换与只读弹窗，不计算采购业务规则。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { ProcurementSnapshot } from './model.ts'
import { createProcurementSource } from './source.ts'
import { ProcurementOverview } from './ProcurementOverview.tsx'
import { createDashboardSource } from './dashboard-source.ts'
import { procurementDashboard } from './dashboard-viewmodel.ts'
import type { ProcurementDashboardData, ProcurementRecord } from './dashboard-model.ts'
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
  const [reader] = useState(source)
  const [boardReader] = useState(() => dashboardSource)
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
  }, [boardReader])
  const [ledger, setLedger] = useState<ProcurementSnapshot['ledger']>()
  useEffect(() => {
    const controller = new AbortController()
    setLedger(undefined)
    void reader.ledger(controller.signal).then((result) => { if (!controller.signal.aborted) setLedger(result) })
    return () => { controller.abort() }
  }, [reader])
  const dashboard = useMemo(() => procurementDashboard(board, new Date(), 'year'), [board])
  const supplierRecords = useMemo(() => supplierInsightRecords(board?.suppliers), [board])
  const suppliers = useMemo(() => supplierInsights(supplierRecords, supplierFilter), [supplierRecords, supplierFilter])
  const openDetails = useCallback((title: string, rows: readonly ProcurementRecord[]) => { setDrill({ title, rows }) }, [])
  const closeDrill = useCallback(() => { setDrill(undefined) }, [])
  return <div className={css.page}>
    <ProcurementOverview ledger={ledger} loading={!ledger} t={t} />
    <div className={css.boardScroll}>
      <ProcurementDashboard model={dashboard} period="year" t={t}
        onDetails={openDetails} />
      <SupplierInsights model={suppliers} filter={supplierFilter} onFilter={setSupplierFilter} />
    </div>
    {drill && <DashboardDetails title={drill.title} records={drill.rows} t={t} onClose={closeDrill} />}
  </div>
}
