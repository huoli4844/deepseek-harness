/** 财务中心容器：独立加载、刷新并下钻已授权的数据快照。 */
import { useEffect, useMemo, useState } from 'react'
import { Button, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import { SummaryDetails } from '../../shared/SummaryDetails.tsx'
import { createFinanceSource } from './source.ts'
import { financeBoard } from './viewmodel.ts'
import { documentDetailRows, projectDetailRows } from './presentation.ts'
import type { FinanceDetailId, FinanceSnapshot } from './model.ts'
import { FinanceScreen } from './FinanceScreen.tsx'
import { FinanceContractLedger } from './FinanceContractLedger.tsx'
import css from './finance-center.module.css'

/** 通过真实项目及财务单据接口显示本人可查看的财务信息。 */
export function FinanceCenter({ t, source = createFinanceSource() }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createFinanceSource>
}) {
  const [read] = useState(() => source)
  const [snapshot, setSnapshot] = useState<FinanceSnapshot>()
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const [detail, setDetail] = useState<FinanceDetailId>()
  useEffect(() => {
    const controller = new AbortController()
    setSnapshot(undefined); setDetail(undefined); setLoading(true)
    void read(controller.signal).then((result) => { if (!controller.signal.aborted) setSnapshot(result) })
      .catch((error: unknown) => { if (!controller.signal.aborted) {
        console.error('[yuanshu] finance board failed', error)
        const failure = { state: 'failure' } as const
        setSnapshot({ projects: failure, contracts: failure, invoices: failure, requests: failure })
      } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => { controller.abort() }
  }, [read, revision])
  const board = useMemo(() => financeBoard(snapshot, new Date()), [snapshot])
  const isProject = detail === 'budget' || detail === 'cost' || detail === 'costTrend' || detail === 'projectComparison'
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
  return <div className={css.page}>
    <div className={css.toolbar}>
      <Button size="sm" variant="toolbar" disabled={loading} aria-label="刷新财务数据" title="刷新"
        icon={<IconRefreshOutlineRegular size={16} />} onClick={() => { setRevision(value => value + 1) }} /></div>
    <FinanceScreen board={board} loading={loading} onDetails={setDetail}
      contractLedger={<FinanceContractLedger key={revision} t={t} />} />
    {detail && <SummaryDetails title={isProject ? '项目预算与成本明细' : isContract ? '合同明细'
      : isInvoice ? '发票明细' : '付款申请明细'}
    closeLabel="关闭" totalLabel="当前结果总数" emptyLabel="暂无记录" t={t} onClose={() => { setDetail(undefined) }}
    columns={columns} getRows={sort => isProject ? projectDetailRows(board.projects, sort)
      : isContract ? documentDetailRows(board.contracts, 'contract', sort)
        : documentDetailRows(isInvoice ? board.invoices : board.requests, isInvoice ? 'invoice' : 'request', sort)} />}
  </div>
}
