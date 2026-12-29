/** 物资中心容器：编排身份权限读取、四页签导航、期间切换、写操作弹窗与下钻，不承载统计规则。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { BusinessWriteModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { writeBusinessResource, type BusinessWriteAction, type BusinessWriteValues } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { createAccessRead, type PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialMetric, MaterialPeriod, MaterialSnapshot, MaterialStage } from './model.ts'
import { createMaterialCenterSource } from './source.ts'
import { materialBoard } from './viewmodel.ts'
import { materialText } from './selectors.ts'
import { materialRiskTarget, type MaterialDrillTarget, type MaterialJump, type MaterialLedgerFocus } from './material-ledger.ts'
import { buildMaterialWorkspace } from './material-workspace.ts'
import { MaterialBoardView, MaterialKpis } from './MaterialCenterView.tsx'
import { MaterialDetails } from './MaterialDetails.tsx'
import { MaterialWorkbench } from './MaterialWorkbench.tsx'
import { MaterialArrivalsTab, MaterialInventoryTab, MaterialStockChecksTab } from './MaterialTabs.tsx'
import wcss from './material-workbench.module.css'
import mcss from './material-center.module.css'

const TABS = [
  { id: 'workbench', label: '物资工作台' },
  { id: 'inventory', label: '库存台账' },
  { id: 'arrivals', label: '到货与验收' },
  { id: 'stock-checks', label: '盘点与差异' },
] as const
type MaterialTab = typeof TABS[number]['id']
const WORKBENCH_VIEWS = [
  { id: 'mine', label: '我的工作台' },
  { id: 'analysis', label: '库存分析' },
  { id: 'flow', label: '业务流程' },
] as const
type WorkbenchView = typeof WORKBENCH_VIEWS[number]['id']

const EMPTY_FAILURE: MaterialSnapshot = {
  materials: { state: 'failure' }, 'material-categories': { state: 'failure' }, inventory: { state: 'failure' },
  arrivals: { state: 'failure' }, 'stock-checks': { state: 'failure' },
}

/** 物资中心：默认展示当前员工的待收货与待盘点，库存分析、台账、到货与盘点页签按权限读取。 */
export function MaterialCenter({ t, source = createMaterialCenterSource(),
  access = createAccessRead(undefined, 'material access'), write = writeBusinessResource, onAskAssistant }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createMaterialCenterSource>
  readonly access?: (signal: AbortSignal) => Promise<PersonalAccess>
  readonly write?: typeof writeBusinessResource
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const [read] = useState(() => source)
  const [readAccess] = useState(() => access)
  const [writeResource] = useState(() => write)
  const [data, setData] = useState<MaterialSnapshot>()
  const [accessState, setAccessState] = useState<PersonalAccess>({ state: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [tab, setTab] = useState<MaterialTab>('workbench')
  const [workbenchView, setWorkbenchView] = useState<WorkbenchView>('mine')
  const [period, setPeriod] = useState<MaterialPeriod>('six-months')
  const [selected, setSelected] = useState<MaterialMetric>()
  const [writeAction, setWriteAction] = useState<BusinessWriteAction>()
  const [jump, setJump] = useState<MaterialJump>()
  const closeDetails = useCallback(() => { setSelected(undefined) }, [])
  const changeTab = useCallback((value: string) => {
    if (TABS.some(item => item.id === value)) { setTab(value as MaterialTab); setSelected(undefined); setJump(undefined) }
  }, [])
  const changeWorkbenchView = useCallback((value: string) => {
    if (WORKBENCH_VIEWS.some(item => item.id === value)) {
      setWorkbenchView(value as WorkbenchView); setSelected(undefined); setJump(undefined)
    }
  }, [])
  const openLedger = useCallback((target: MaterialDrillTarget,
    options?: { readonly stage?: MaterialStage; readonly focus?: MaterialLedgerFocus }) => {
    setJump(previous => ({ ...target, ...options, nonce: (previous?.nonce ?? 0) + 1 }))
    setTab(target.tab)
    setSelected(undefined)
  }, [])
  const drillRisk = useCallback((metric: MaterialMetric) => {
    const target = materialRiskTarget(metric.id)
    if (target === undefined) return
    const ids = metric.state === 'ready' ? metric.records.map(item => materialText(item.record.id)) : []
    openLedger(target, { focus: { title: t(`materialCenter.${metric.id}`), ids } })
  }, [openLedger, t])
  const openAnalysis = useCallback(() => { setWorkbenchView('analysis'); setSelected(undefined) }, [])
  const openInventory = useCallback(() => { openLedger({ tab: 'inventory', sub: 'inventory' }) }, [openLedger])
  const openArrivals = useCallback((stage?: MaterialStage) => {
    openLedger({ tab: 'arrivals', sub: 'records' }, stage === undefined ? {} : { stage })
  }, [openLedger])
  const openStockChecks = useCallback((stage?: MaterialStage) => {
    openLedger({ tab: 'stock-checks', sub: 'checks' }, stage === undefined ? {} : { stage })
  }, [openLedger])
  useEffect(() => {
    const controller = new AbortController()
    if (reloadKey === 0) { setData(undefined); setSelected(undefined) }
    void read(controller.signal, (value) => { if (!controller.signal.aborted) setData(value) })
      .then((result) => { if (!controller.signal.aborted) setData(result) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('[yuanshu] material center failed', error)
          setData(EMPTY_FAILURE)
        }
      })
    void readAccess(controller.signal).then((state) => { if (!controller.signal.aborted) setAccessState(state) })
    return () => { controller.abort() }
  }, [read, readAccess, reloadKey])
  const snapshot = useMemo<MaterialSnapshot | undefined>(() => data === undefined ? undefined : { ...data, identity: accessState },
    [data, accessState])
  const model = useMemo(() => materialBoard(snapshot, new Date(), period), [snapshot, period])
  const workspace = useMemo(() => buildMaterialWorkspace(snapshot, t), [snapshot, t])
  const riskMetrics = useMemo(() => model.attention.filter(metric => materialRiskTarget(metric.id) !== undefined), [model])
  const submitWrite = useCallback(async (values: BusinessWriteValues): Promise<string> => {
    if (writeAction === undefined) throw new Error('没有可执行的写操作。')
    await writeResource(writeAction.path, writeAction.method, writeAction.buildBody(values))
    setReloadKey(key => key + 1)
    return writeAction.successText
  }, [writeAction, writeResource])
  const closeWrite = useCallback(() => { setWriteAction(undefined) }, [])
  return <div className={wcss.page}>
    <div className={wcss.heading}>
      <ManagementTabs label="物资工作台信息范围" value={tab} variant="segmented" onChange={changeTab} items={TABS} />
    </div>
    <div className={wcss.workbenchTab} role="tabpanel" aria-label={TABS.find(item => item.id === tab)?.label ?? '物资工作台'}
      key={`${tab}:${jump?.nonce ?? 0}`}>
      {tab === 'workbench' && <>
        <div className={wcss.subTabsRow}>
          <ManagementTabs label="物资工作台视图" value={workbenchView} variant="segmented"
            onChange={changeWorkbenchView} items={WORKBENCH_VIEWS} />
          {workbenchView === 'analysis' && <div className={wcss.controls}>
            <select aria-label={t('materialCenter.period')} value={period} onChange={(event) => {
              if (event.target.value === 'year' || event.target.value === 'six-months') {
                setPeriod(event.target.value); setSelected(undefined)
              }
            }}><option value="year">{t('materialCenter.year')}</option><option value="six-months">{t('materialCenter.sixMonths')}</option></select>
          </div>}
        </div>
        {workbenchView === 'mine' && <div className={wcss.fillScroll}>
          <MaterialWorkbench snapshot={snapshot} access={accessState} t={t}
            onAskAssistant={onAskAssistant} onRequestWrite={setWriteAction} riskMetrics={riskMetrics}
            onOpenRisk={drillRisk} onOpenAnalysis={openAnalysis} onOpenInventory={openInventory}
            onOpenArrivals={openArrivals} onOpenStockChecks={openStockChecks} />
        </div>}
        {workbenchView === 'analysis' && <>
          <MaterialKpis metrics={model.kpis} t={t} onDetails={setSelected} />
          <div className={mcss.scroll}><MaterialBoardView model={model} data={snapshot} t={t}
            onDetails={setSelected} onDrill={drillRisk} /></div>
        </>}
        {workbenchView === 'flow' && <div className={wcss.scroll}>
          <RoleBusinessFlow role="materials" />
        </div>}
      </>}
      {tab === 'inventory' && <div className={`${wcss.workbenchTab} ${wcss.fillScroll}`}>
        <MaterialInventoryTab snapshot={snapshot} workspace={workspace} jump={jump} onAskAssistant={onAskAssistant} />
      </div>}
      {tab === 'arrivals' && <div className={`${wcss.workbenchTab} ${wcss.fillScroll}`}>
        <MaterialArrivalsTab snapshot={snapshot} workspace={workspace} access={accessState} jump={jump}
          onAskAssistant={onAskAssistant} onRequestWrite={setWriteAction} />
      </div>}
      {tab === 'stock-checks' && <div className={`${wcss.workbenchTab} ${wcss.fillScroll}`}>
        <MaterialStockChecksTab snapshot={snapshot} workspace={workspace} access={accessState} jump={jump}
          onAskAssistant={onAskAssistant} onRequestWrite={setWriteAction} />
      </div>}
    </div>
    {selected && <MaterialDetails key={selected.id} metric={selected} data={snapshot} t={t} onClose={closeDetails} />}
    {writeAction && <BusinessWriteModal key={writeAction.id} action={writeAction} onClose={closeWrite}
      onSubmit={submitWrite} />}
  </div>
}
