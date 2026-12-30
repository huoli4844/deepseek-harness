/** 质量中心容器：编排完整读取、四页签导航、期间切换、跨页签下钻、写操作弹窗和明细，不承载统计规则或直接请求。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { BusinessWriteModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { writeBusinessResource, type BusinessWriteAction, type BusinessWriteValues } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityClosureView, QualityInspectionView, QualityIssueView, QualityMetric, QualityPeriod,
  QualitySnapshot, QualityTabId, QualityWorkbenchView } from './model.ts'
import type { QualityLedgerTarget, QualityQuickTarget } from './quality-navigation.ts'
import { qualityAttentionLedger } from './quality-navigation.ts'
import { createQualitySource } from './source.ts'
import { qualityBoard } from './viewmodel.ts'
import { buildQualityWorkspace } from './quality-workspace.ts'
import { QualityKpis, QualityAttention } from './QualityOverview.tsx'
import { QualityChartCard } from './QualityCharts.tsx'
import { QualityDetails } from './QualityDetails.tsx'
import { QualityWorkbench } from './QualityWorkbench.tsx'
import { QualityClosureTab, QualityInspectionsTab, QualityIssuesTab } from './QualityWorkspaceTabs.tsx'
import css from './quality-center.module.css'

const TABS: readonly { readonly id: QualityTabId; readonly label: string }[] = [
  { id: 'workbench', label: '质量工作台' },
  { id: 'inspections', label: '检验与任务' },
  { id: 'issues', label: '不合格与异常' },
  { id: 'closure', label: '闭环与追溯' },
]
const WORKBENCH_VIEWS: readonly { readonly id: QualityWorkbenchView; readonly label: string }[] = [
  { id: 'mine', label: '我的工作台' },
  { id: 'analysis', label: '质量分析' },
  { id: 'flow', label: '业务流程' },
]

/** 质量综合面板；数据源与写入器可注入，卸载时取消旧读取，写成功后重新读取质量数据。 */
export function QualityCenter({ t, source = createQualitySource(), write = writeBusinessResource, onAskAssistant }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createQualitySource>
  readonly write?: typeof writeBusinessResource
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const [read] = useState(() => source)
  const [writeResource] = useState(() => write)
  const [tab, setTab] = useState<QualityTabId>('workbench')
  const [workbenchView, setWorkbenchView] = useState<QualityWorkbenchView>('mine')
  const [inspectionView, setInspectionView] = useState<QualityInspectionView>('records')
  const [issueView, setIssueView] = useState<QualityIssueView>('ncm')
  const [closureView, setClosureView] = useState<QualityClosureView>('arrivals')
  const [period, setPeriod] = useState<QualityPeriod>('six-months')
  const [snapshot, setSnapshot] = useState<QualitySnapshot>()
  const [selected, setSelected] = useState<QualityMetric>()
  const [writeAction, setWriteAction] = useState<BusinessWriteAction>()
  const [reloadKey, setReloadKey] = useState(0)
  const closeDetails = useCallback(() => { setSelected(undefined) }, [])
  const changeTab = useCallback((value: string) => {
    if (TABS.some(item => item.id === value)) {
      setTab(value as QualityTabId)
      setSelected(undefined)
    }
  }, [])
  const changeWorkbenchView = useCallback((value: string) => {
    if (WORKBENCH_VIEWS.some(item => item.id === value)) {
      setWorkbenchView(value as QualityWorkbenchView)
      setSelected(undefined)
    }
  }, [])
  const openLedger = useCallback((target: QualityLedgerTarget) => {
    setTab(target.tab)
    if (target.tab === 'inspections') setInspectionView(target.view)
    else if (target.tab === 'issues') setIssueView(target.view)
    else setClosureView(target.view)
    setSelected(undefined)
  }, [])
  const openQuick = useCallback((target: QualityQuickTarget) => {
    if (target.kind === 'analysis') {
      setTab('workbench')
      setWorkbenchView('analysis')
      setSelected(undefined)
      return
    }
    openLedger(target.target)
  }, [openLedger])
  const openAttentionLedger = useCallback((metric: QualityMetric) => {
    const target = qualityAttentionLedger(metric.id)
    if (target !== undefined) openLedger(target)
  }, [openLedger])
  useEffect(() => {
    const controller = new AbortController()
    if (reloadKey === 0) { setSnapshot(undefined); setSelected(undefined) }
    void read(controller.signal, (value) => { if (!controller.signal.aborted) setSnapshot(value) })
      .then((result) => { if (!controller.signal.aborted) setSnapshot(result) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('[yuanshu] quality board failed', error)
          const failure = { state: 'failure' } as const
          setSnapshot({ inspections: failure, 'ncm-orders': failure, 'quality-exceptions': failure,
            'inspection-plans': failure, arrivals: failure, identity: failure })
        }
      })
    return () => { controller.abort() }
  }, [read, reloadKey])
  const model = useMemo(() => qualityBoard(snapshot, new Date(), period), [snapshot, period])
  const workspace = useMemo(() => buildQualityWorkspace(snapshot, t), [snapshot, t])
  const submitWrite = useCallback(async (values: BusinessWriteValues): Promise<string> => {
    if (writeAction === undefined) throw new Error('没有可执行的写操作。')
    await writeResource(writeAction.path, writeAction.method, writeAction.buildBody(values))
    setReloadKey(key => key + 1)
    return writeAction.successText
  }, [writeAction, writeResource])
  const closeWrite = useCallback(() => { setWriteAction(undefined) }, [])
  return <div className={css.page}>
    <div className={css.heading}>
      <ManagementTabs label="质量工作台信息范围" value={tab} variant="segmented" onChange={changeTab} items={TABS} />
    </div>
    <div className={css.workbenchTab} role="tabpanel" aria-label={TABS.find(item => item.id === tab)?.label ?? '质量工作台'} key={tab}>
      {tab === 'workbench' && <div className={css.subTabsRow}>
        <ManagementTabs label="质量工作台视图" value={workbenchView} variant="segmented"
          onChange={changeWorkbenchView} items={WORKBENCH_VIEWS} />
        {workbenchView === 'analysis' && <div className={css.controls}>
          <select aria-label={t('quality.period')} value={period} onChange={(event) => {
            if (event.target.value === 'year' || event.target.value === 'six-months') {
              setPeriod(event.target.value); setSelected(undefined)
            }
          }}><option value="year">{t('quality.year')}</option><option value="six-months">{t('quality.sixMonths')}</option></select>
        </div>}
      </div>}
      {tab === 'workbench' && workbenchView === 'mine' && <div className={css.fillScroll}>
        <QualityWorkbench snapshot={snapshot} t={t} onAskAssistant={onAskAssistant}
          onRequestWrite={setWriteAction} onOpenQuick={openQuick} />
      </div>}
      {tab === 'workbench' && workbenchView === 'analysis' && <>
        <QualityKpis metrics={model.kpis} t={t} onDetails={setSelected} />
        <div className={css.scroll}><div className={css.grid}>
          {model.charts.map(metric => <QualityChartCard key={metric.id} metric={metric} t={t}
            dictionaries={snapshot?.dictionaries} onDetails={setSelected} />)}
          <QualityAttention metrics={model.risks} t={t} onDetails={setSelected} onOpenLedger={openAttentionLedger} />
        </div></div>
      </>}
      {tab === 'workbench' && workbenchView === 'flow' && <div className={css.scroll}>
        <RoleBusinessFlow role="quality" />
      </div>}
      {tab === 'inspections' && <div className={`${css.scroll} ${css.fillScroll}`}>
        <QualityInspectionsTab snapshot={snapshot} workspace={workspace} onAskAssistant={onAskAssistant}
          onRequestWrite={setWriteAction} view={inspectionView} onViewChange={setInspectionView} />
      </div>}
      {tab === 'issues' && <div className={`${css.scroll} ${css.fillScroll}`}>
        <QualityIssuesTab snapshot={snapshot} workspace={workspace} onAskAssistant={onAskAssistant}
          onRequestWrite={setWriteAction} view={issueView} onViewChange={setIssueView} />
      </div>}
      {tab === 'closure' && <div className={`${css.scroll} ${css.fillScroll}`}>
        <QualityClosureTab snapshot={snapshot} workspace={workspace} onAskAssistant={onAskAssistant}
          onRequestWrite={setWriteAction} view={closureView} onViewChange={setClosureView} />
      </div>}
    </div>
    {selected && <QualityDetails key={selected.id} metric={selected} t={t}
      dictionaries={snapshot?.dictionaries} onClose={closeDetails} />}
    {writeAction && <BusinessWriteModal key={writeAction.id} action={writeAction} onClose={closeWrite}
      onSubmit={submitWrite} />}
  </div>
}
