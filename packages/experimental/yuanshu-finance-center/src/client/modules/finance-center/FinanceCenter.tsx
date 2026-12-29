/** 财务中心容器：独立加载已授权的数据快照，并按卡片查看统计明细与登记付款回执。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { createFinanceSource } from './source.ts'
import { financeBoard } from './viewmodel.ts'
import { financeQueue } from './finance-queue-viewmodel.ts'
import type { FinanceDetailId, FinanceSnapshot } from './model.ts'
import { financeMonths } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { BusinessWriteModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { writeBusinessResource, type BusinessWriteAction, type BusinessWriteValues } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { createAccessRead, type PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementPeriodControls } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ManagementPeriod } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { periodMonths } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { expenditureBoard } from './expenditure-viewmodel.ts'
import { financePayrollView } from './finance-payroll-viewmodel.ts'
import { FinanceScreen } from './FinanceScreen.tsx'
import { FinanceDetailCards } from './FinanceDetailCards.tsx'
import { financeDetailCards } from './finance-cards-viewmodel.ts'
import css from './finance-center.module.css'

function detailTitle(detail: FinanceDetailId): string {
  if (detail === 'budget') return '项目预算明细'
  if (detail === 'cost') return '项目成本明细'
  if (detail === 'projectComparison') return '项目预算与成本明细'
  if (detail === 'contractAmount' || detail === 'contracts' || detail === 'contractTrend'
    || detail === 'contractStatuses' || detail === 'contractTypes') return '合同明细'
  if (detail === 'invoices' || detail === 'invoiceTrend' || detail === 'invoiceStatuses') return '发票明细'
  return '付款申请明细'
}

/** 通过真实项目及财务单据接口显示本人可查看的财务信息，并承载登记付款回执的确认弹窗。 */
export function FinanceCenter({ source = createFinanceSource(), onAskAssistant, access = createAccessRead(undefined, 'finance access'),
  write = writeBusinessResource }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createFinanceSource>
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly access?: (signal: AbortSignal) => Promise<PersonalAccess>
  readonly write?: typeof writeBusinessResource
}) {
  const [mode, setMode] = useState<ManagementPeriod>('month')
  const [month, setMonth] = useState(() => financeMonths(new Date()).at(-1) ?? '')
  const [updated, setUpdated] = useState('')
  const [read] = useState(() => source)
  const [readAccess] = useState(() => access)
  const [writeResource] = useState(() => write)
  const [snapshot, setSnapshot] = useState<FinanceSnapshot>()
  const [accessState, setAccessState] = useState<PersonalAccess>({ state: 'loading' })
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [detail, setDetail] = useState<FinanceDetailId>()
  const [writeAction, setWriteAction] = useState<BusinessWriteAction>()
  const closeDetails = useCallback(() => { setDetail(undefined) }, [])
  const closeWrite = useCallback(() => { setWriteAction(undefined) }, [])
  useEffect(() => {
    const controller = new AbortController()
    if (reloadKey === 0) { setSnapshot(undefined); setDetail(undefined); setUpdated('') }
    setLoading(true)
    void read(controller.signal, (value) => { if (!controller.signal.aborted) { setSnapshot(value); setUpdated(new Date().toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' })) } })
      .then((result) => { if (!controller.signal.aborted) { setSnapshot(result); setUpdated(new Date().toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' })) } })
      .catch((error: unknown) => { if (!controller.signal.aborted) {
        console.error('[yuanshu] finance board failed', error)
        const failure = { state: 'failure' } as const
        setSnapshot({ projects: failure, contracts: failure, invoices: failure, requests: failure })
      } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    void readAccess(controller.signal).then((state) => { if (!controller.signal.aborted) setAccessState(state) })
    return () => { controller.abort() }
  }, [read, readAccess, reloadKey])
  const submitWrite = useCallback(async (values: BusinessWriteValues): Promise<string> => {
    if (writeAction === undefined) throw new Error('没有可执行的办理动作。')
    await writeResource(writeAction.path, writeAction.method, writeAction.buildBody(values))
    setReloadKey(key => key + 1)
    return writeAction.successText
  }, [writeAction, writeResource])
  const board = useMemo(() => financeBoard(snapshot, new Date(), periodMonths(month, mode)), [snapshot, month, mode])
  const expenditure = useMemo(() => expenditureBoard(snapshot?.requests, snapshot?.expenditure, month, mode), [snapshot, month, mode])
  const payroll = useMemo(() => financePayrollView(snapshot?.expenditure), [snapshot])
  const queue = useMemo(() => financeQueue({ board, snapshot, month, mode, now: new Date() }),
    [board, snapshot, month, mode])
  const detailCards = useMemo(() => detail === undefined ? [] : financeDetailCards(board, detail), [board, detail])
  return <div className={css.page}>
    <FinanceScreen expenditure={expenditure} payroll={payroll} toolbar={<ManagementPeriodControls month={month} mode={mode}
      onMonth={setMonth} onMode={setMode} updated={updated} />}
    board={board} loading={loading} onDetails={setDetail} queue={queue} onAskAssistant={onAskAssistant}
    access={accessState} onRequestWrite={setWriteAction}
    />
    {detail !== undefined && <FinanceDetailCards title={detailTitle(detail)} closeLabel="关闭"
      emptyLabel="暂无记录" cards={detailCards} onClose={closeDetails} />}
    {writeAction !== undefined && <BusinessWriteModal key={writeAction.id} action={writeAction} onClose={closeWrite}
      onSubmit={submitWrite} />}
  </div>
}
