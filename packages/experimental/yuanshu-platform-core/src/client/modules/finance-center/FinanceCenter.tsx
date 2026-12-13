/** 财务中心容器：独立加载并下钻已授权的数据快照。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { ArchiveSort } from '../../shared/ArchiveTable.tsx'
import { SummaryDetails } from '../../shared/SummaryDetails.tsx'
import { createFinanceSource } from './source.ts'
import { financeBoard } from './viewmodel.ts'
import { documentDetailRows, projectDetailRows } from './presentation.ts'
import type { FinanceDetailId, FinanceSnapshot } from './model.ts'
import { financeMonths } from './dates.ts'
import { financeDecisionBoard } from './decision-viewmodel.ts'
import { ManagementPeriodControls } from '../../shared/management/ManagementPeriodControls.tsx'
import type { ManagementPeriod } from '../../shared/management/period-model.ts'
import { periodMonths } from '../../shared/management/period-viewmodel.ts'
import { expenditureBoard } from './expenditure-viewmodel.ts'
import { FinanceScreen } from './FinanceScreen.tsx'
import css from './finance-center.module.css'

/** 通过真实项目及财务单据接口显示本人可查看的财务信息。 */
export function FinanceCenter({ t, source = createFinanceSource() }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createFinanceSource>
}) {
  const [mode, setMode] = useState<ManagementPeriod>('month')
  const [month, setMonth] = useState(() => financeMonths(new Date()).at(-1) ?? '')
  const [updated, setUpdated] = useState('')
  const [read] = useState(() => source)
  const [snapshot, setSnapshot] = useState<FinanceSnapshot>()
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<FinanceDetailId>()
  const closeDetails = useCallback(() => { setDetail(undefined) }, [])
  useEffect(() => {
    const controller = new AbortController()
    setSnapshot(undefined); setDetail(undefined); setUpdated(''); setLoading(true)
    void read(controller.signal, (value) => { if (!controller.signal.aborted) { setSnapshot(value); setUpdated(new Date().toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' })) } })
      .then((result) => { if (!controller.signal.aborted) { setSnapshot(result); setUpdated(new Date().toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' })) } })
      .catch((error: unknown) => { if (!controller.signal.aborted) {
        console.error('[yuanshu] finance board failed', error)
        const failure = { state: 'failure' } as const
        setSnapshot({ projects: failure, contracts: failure, invoices: failure, requests: failure })
      } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => { controller.abort() }
  }, [read])
  const board = useMemo(() => financeBoard(snapshot, new Date(), periodMonths(month, mode)), [snapshot, month, mode])
  const decision = useMemo(() => financeDecisionBoard(board, month, mode), [board, month, mode])
  const expenditure = useMemo(() => expenditureBoard(snapshot?.requests, snapshot?.expenditure, month, mode), [snapshot, month, mode])
  const isProject = detail === 'budget' || detail === 'cost' || detail === 'projectComparison'
  const isContract = detail === 'contractAmount' || detail === 'contracts' || detail === 'contractTrend'
    || detail === 'contractStatuses' || detail === 'contractTypes'
  const isInvoice = detail === 'invoices' || detail === 'invoiceTrend' || detail === 'invoiceStatuses'
  const columns = isProject ? [
    { key: 'code', label: '项目编码', width: 160 }, { key: 'name', label: '项目名称', width: 240 },
    { key: 'budget', label: '预算（元）', width: 140 }, { key: 'cost', label: '成本（元）', width: 140 },
    { key: 'manager', label: '负责人', width: 140 },
  ] : isContract ? [{ key: 'code', label: '合同编号', width: 180 }, { key: 'name', label: '合同名称', width: 240 },
    { key: 'status', label: '状态', width: 140 }, { key: 'category', label: '合同类型', width: 140 },
    { key: 'amount', label: '合同金额', width: 140 }, { key: 'created', label: '创建时间', width: 160 }]
    : [{ key: 'code', label: '单据编号', width: 180 }, { key: 'name', label: '说明', width: 240 },
      { key: 'status', label: '状态', width: 140 }, { key: 'amount', label: isInvoice ? '发票金额' : '申请金额', width: 140 },
      { key: 'created', label: isInvoice ? '发票日期' : '创建时间', width: 160 }]
  const detailRows = useCallback((sort: ArchiveSort) => isProject ? projectDetailRows(board.projects, sort)
    : isContract ? documentDetailRows(board.contracts, 'contract', sort)
      : documentDetailRows(isInvoice ? board.invoices : board.requests, isInvoice ? 'invoice' : 'request', sort),
  [board, isProject, isContract, isInvoice])
  return <div className={css.page}>
    <FinanceScreen expenditure={expenditure} toolbar={<ManagementPeriodControls month={month} mode={mode}
      onMonth={setMonth} onMode={setMode} updated={updated} />}
    decision={decision} board={board} loading={loading} onDetails={setDetail}
    />
    {detail && <SummaryDetails title={isProject ? '项目预算与成本明细' : isContract ? '合同明细'
      : isInvoice ? '发票明细' : '付款申请明细'}
    closeLabel="关闭" totalLabel="当前结果总数" emptyLabel="暂无记录" t={t} onClose={closeDetails}
    columns={columns} getRows={detailRows} />}
  </div>
}
