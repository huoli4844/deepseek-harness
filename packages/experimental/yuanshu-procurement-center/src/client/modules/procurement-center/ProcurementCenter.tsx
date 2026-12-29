/** 采购中心容器：编排综合数据、身份权限、四页签导航、写操作确认与明细下钻，不计算采购业务规则。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { BusinessWriteModal } from '../../shared/BusinessWriteModal.tsx'
import { writeBusinessResource, type BusinessWriteAction, type BusinessWriteValues } from '../../shared/business-write.ts'
import { createAccessRead, type PersonalAccess } from '../../shared/personal-identity.ts'
import { SegmentedTabs } from '../../shared/SegmentedTabs.tsx'
import type { ProcurementLedgerRoute, ProcurementLedgerTarget, ProcurementT, ProcurementSnapshot } from './model.ts'
import { createProcurementSource } from './source.ts'
import { ProcurementOverview } from './ProcurementOverview.tsx'
import { createDashboardSource } from './dashboard-source.ts'
import { procurementDashboard } from './dashboard-viewmodel.ts'
import type { ProcurementDashboardData, ProcurementRecord } from './dashboard-model.ts'
import { ProcurementDashboard } from './ProcurementDashboard.tsx'
import { DashboardDetails } from './DashboardDetails.tsx'
import { buildProcurementWorkspace } from './procurement-workspace.ts'
import { ProcurementWorkbench } from './ProcurementWorkbench.tsx'
import { ProcurementOrdersTab, ProcurementSourcingTab, ProcurementSuppliersTab } from './ProcurementTabs.tsx'
import css from './procurement.module.css'
import wcss from './procurement-workspace.module.css'

const TABS = [
  { id: 'workbench', label: '采购工作台' },
  { id: 'sourcing', label: '请购与寻源' },
  { id: 'orders', label: '订单与交付' },
  { id: 'suppliers', label: '供应商' },
] as const
type ProcurementTab = typeof TABS[number]['id']
const WORKBENCH_VIEWS = [
  { id: 'mine', label: '我的工作台' },
  { id: 'analysis', label: '采购分析' },
  { id: 'flow', label: '业务流程' },
] as const
type WorkbenchView = typeof WORKBENCH_VIEWS[number]['id']

/** 采购中心：默认展示当前员工待办，采购分析、请购与寻源、订单与交付、供应商按权限读取。 */
export function ProcurementCenter({ t, source = createProcurementSource(), dashboardSource = createDashboardSource(),
  access = createAccessRead(undefined, 'procurement access'), write = writeBusinessResource, onAskAssistant }: {
  readonly t: ProcurementT
  readonly dashboardSource?: ReturnType<typeof createDashboardSource>
  readonly source?: ReturnType<typeof createProcurementSource>
  readonly access?: (signal: AbortSignal) => Promise<PersonalAccess>
  readonly write?: typeof writeBusinessResource
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const [reader] = useState(source)
  const [boardReader] = useState(() => dashboardSource)
  const [readAccess] = useState(() => access)
  const [writeResource] = useState(() => write)
  const [board, setBoard] = useState<ProcurementDashboardData>()
  const [ledger, setLedger] = useState<ProcurementSnapshot['ledger']>()
  const [accessState, setAccessState] = useState<PersonalAccess>({ state: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [tab, setTab] = useState<ProcurementTab>('workbench')
  const [workbenchView, setWorkbenchView] = useState<WorkbenchView>('mine')
  const [ledgerRoute, setLedgerRoute] = useState<ProcurementLedgerRoute>()
  const [ledgerNonce, setLedgerNonce] = useState(0)
  const [drill, setDrill] = useState<{ readonly title: string; readonly rows: readonly ProcurementRecord[] }>()
  const [writeAction, setWriteAction] = useState<BusinessWriteAction>()
  const target = useMemo<ProcurementLedgerTarget | undefined>(() =>
    ledgerRoute === undefined ? undefined : { ...ledgerRoute, nonce: ledgerNonce }, [ledgerRoute, ledgerNonce])
  const closeDrill = useCallback(() => { setDrill(undefined) }, [])
  const openLedger = useCallback((route: ProcurementLedgerRoute) => {
    setDrill(undefined)
    setLedgerRoute(route)
    setLedgerNonce(value => value + 1)
    setTab(route.tab)
  }, [])
  const clearLedgerTarget = useCallback(() => { setLedgerRoute(undefined) }, [])
  const changeTab = useCallback((value: string) => {
    if (TABS.some(item => item.id === value)) {
      setTab(value as ProcurementTab)
      setDrill(undefined)
      setLedgerRoute(undefined)
    }
  }, [])
  const changeWorkbenchView = useCallback((value: string) => {
    if (WORKBENCH_VIEWS.some(item => item.id === value)) {
      setWorkbenchView(value as WorkbenchView)
      setDrill(undefined)
      setLedgerRoute(undefined)
    }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    if (reloadKey === 0) { setBoard(undefined); setDrill(undefined) }
    void boardReader(controller.signal, (value) => { if (!controller.signal.aborted) setBoard(value) }).catch(() => {
      if (!controller.signal.aborted) setBoard(undefined)
    })
    void reader.ledger(controller.signal).then((result) => { if (!controller.signal.aborted) setLedger(result) })
    void readAccess(controller.signal).then((state) => { if (!controller.signal.aborted) setAccessState(state) })
    return () => { controller.abort() }
  }, [boardReader, reader, readAccess, reloadKey])
  const dashboard = useMemo(() => procurementDashboard(board, new Date(), 'year'), [board])
  const workspace = useMemo(() => buildProcurementWorkspace(board, t), [board, t])
  const openDetails = useCallback((title: string, rows: readonly ProcurementRecord[]) => { setDrill({ title, rows }) }, [])
  const submitWrite = useCallback(async (values: BusinessWriteValues): Promise<string> => {
    if (writeAction === undefined) throw new Error('没有可执行的写操作。')
    await writeResource(writeAction.path, writeAction.method, writeAction.buildBody(values))
    setReloadKey(key => key + 1)
    return writeAction.successText
  }, [writeAction, writeResource])
  const closeWrite = useCallback(() => { setWriteAction(undefined) }, [])
  return <div className={css.page}>
    <div className={wcss.heading}>
      <SegmentedTabs label="采购工作台信息范围" value={tab} onChange={changeTab} items={TABS} />
    </div>
    <div className={wcss.workbenchTab} role="tabpanel" aria-label={TABS.find(item => item.id === tab)?.label ?? '采购工作台'} key={tab}>
      {tab === 'workbench' && <>
        <div className={wcss.subTabsRow}>
          <SegmentedTabs label="采购工作台视图" value={workbenchView}
            onChange={changeWorkbenchView} items={WORKBENCH_VIEWS} />
        </div>
        {workbenchView === 'mine' && <div className={wcss.overviewScroll}>
          <ProcurementWorkbench data={board} access={accessState} t={t} embedded
            onAskAssistant={onAskAssistant} onRequestWrite={setWriteAction} onOpenLedger={openLedger} />
        </div>}
        {workbenchView === 'analysis' && <>
          <ProcurementOverview ledger={ledger} loading={!ledger} t={t} />
          <div className={css.boardScroll}>
            <ProcurementDashboard model={dashboard} period="year" t={t} onDetails={openDetails}
              onOpenLedger={openLedger} />
          </div>
        </>}
        {workbenchView === 'flow' && <div className={wcss.overviewScroll}>
          <RoleBusinessFlow role="procurement" />
        </div>}
      </>}
      {tab === 'sourcing' && <div className={`${wcss.workbenchTab} ${wcss.fillScroll}`}>
        <ProcurementSourcingTab data={board} workspace={workspace} access={accessState}
          onAskAssistant={onAskAssistant} onRequestWrite={setWriteAction}
          target={target?.tab === 'sourcing' ? target : undefined} onClearTarget={clearLedgerTarget} />
      </div>}
      {tab === 'orders' && <div className={`${wcss.workbenchTab} ${wcss.fillScroll}`}>
        <ProcurementOrdersTab data={board} workspace={workspace} access={accessState}
          onAskAssistant={onAskAssistant} onRequestWrite={setWriteAction}
          target={target?.tab === 'orders' ? target : undefined} onClearTarget={clearLedgerTarget} />
      </div>}
      {tab === 'suppliers' && <div className={`${wcss.workbenchTab} ${wcss.fillScroll}`}>
        <ProcurementSuppliersTab data={board} workspace={workspace} access={accessState}
          onAskAssistant={onAskAssistant} onRequestWrite={setWriteAction}
          target={target?.tab === 'suppliers' ? target : undefined} onClearTarget={clearLedgerTarget} />
      </div>}
    </div>
    {drill && <DashboardDetails title={drill.title} records={drill.rows} t={t} onClose={closeDrill} />}
    {writeAction && <BusinessWriteModal key={writeAction.id} action={writeAction} onClose={closeWrite}
      onSubmit={submitWrite} />}
  </div>
}
