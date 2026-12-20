/** 人力中心容器：统一一级页签，组合工作台、生命周期、资源页与项目投入。 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { HrBusinessFlowGraph } from './HrBusinessFlowGraph.tsx'
import { fetchHrLifecycleOverview } from './lifecycle-source.ts'
import type { HrLifecycleOverview } from './lifecycle-source.ts'
import { humanBoard } from './viewmodel.ts'
import { fetchHumanRecordCounts, humanRecordFailureCounts } from './records-source.ts'
import type { HumanRecordCount } from './records-source.ts'
import { humanRecordItems } from './records-viewmodel.ts'
import { loadHumanDecisions } from './decision-source.ts'
import type { HumanDecisionSnapshot } from './decision-model.ts'
import { humanDecisionBoard } from './decision-viewmodel.ts'
import { HumanDecisionScreen } from './HumanDecisionScreen.tsx'
import { HomeAnalysisView } from './HomeAnalysisView.tsx'
import { HomeMineView } from './HomeMineView.tsx'
import { EquipmentHoursPanel } from './EquipmentHoursPanel.tsx'
import { ManagementPeriodControls } from '../../shared/management/ManagementPeriodControls.tsx'
import type { ManagementPeriod } from '../../shared/management/period-model.ts'
import styles from '../../shared/management/management.module.css'
import { financeMonths } from '../finance-center/dates.ts'
import { ManagementTabs } from '../../shared/management/ManagementTabs.tsx'
import { HrStageWorkbench } from './HrStageWorkbench.tsx'
import { HrResourcePanel } from './HrResourcePanel.tsx'
import { HrContractDueNotice, HrEmployeeOverview, HrExitIntro, HrPayrollIntro, HrPerformanceIntro, HrRecruitIntro } from './HrTabIntros.tsx'
import { HR_RESOURCE_GROUPS } from './hr-resource-model.ts'
import type { HrResourceSchema, HrTabId } from './hr-resource-model.ts'
import { fetchHrSchema } from './hr-resource-source.ts'
import { parseHrSchemaMap } from './hr-resource-viewmodel.ts'
import css from './human-center.module.css'

type HomeViewId = 'overview' | 'analysis' | 'flow'
type ProjectViewId = 'labor' | 'equipment'

const VIEWS: readonly { readonly id: HrTabId; readonly label: string }[] = [
  { id: 'home', label: '工作台' },
  { id: 'lifecycle', label: '员工与生命周期' },
  ...HR_RESOURCE_GROUPS.map(group => ({ id: group.tab, label: group.label })),
  { id: 'projects', label: '项目投入' },
]

const HOME_VIEWS: readonly { readonly id: HomeViewId; readonly label: string }[] = [
  { id: 'overview', label: '运营总览' },
  { id: 'analysis', label: '人力分析' },
  { id: 'flow', label: '业务流程' },
]

const PROJECT_VIEWS: readonly { readonly id: ProjectViewId; readonly label: string }[] = [
  { id: 'labor', label: '工时与人员分配' },
  { id: 'equipment', label: '设备工时' },
]

function isHrTabId(value: string): value is HrTabId {
  return VIEWS.some(item => item.id === value)
}

function isHomeViewId(value: string): value is HomeViewId {
  return value === 'overview' || value === 'analysis' || value === 'flow'
}

function isProjectViewId(value: string): value is ProjectViewId {
  return value === 'labor' || value === 'equipment'
}

/** 展示工作台子视图、生命周期阶段、资源页签与项目投入。 */
export function HumanCenter({ onAskAssistant }: {
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
} = {}) {
  const [view, setView] = useState<HrTabId>('home')
  const [homeView, setHomeView] = useState<HomeViewId>('overview')
  const [projectView, setProjectView] = useState<ProjectViewId>('labor')
  const [flowOpen, setFlowOpen] = useState(false)
  const [resourceByTab, setResourceByTab] = useState<Readonly<Partial<Record<HrTabId, string>>>>({})
  const [schemaMap, setSchemaMap] = useState<Readonly<Record<string, HrResourceSchema>>>({})
  const [mode, setMode] = useState<ManagementPeriod>('month')
  const [month, setMonth] = useState(() => financeMonths(new Date()).at(-1) ?? '')
  const [decisionSnapshot, setDecisionSnapshot] = useState<HumanDecisionSnapshot>()
  const [overview, setOverview] = useState<HrLifecycleOverview>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [recordCounts, setRecordCounts] = useState<readonly HumanRecordCount[]>()
  useEffect(() => {
    const controller = new AbortController()
    setDecisionSnapshot(undefined)
    void loadHumanDecisions(controller.signal, (value) => {
      if (!controller.signal.aborted) setDecisionSnapshot(value)
    }).catch((decisionsError: unknown) => {
      if (!controller.signal.aborted) console.error('[yuanshu] human decisions failed', decisionsError)
    })
    setOverview(undefined)
    setLoading(true)
    setError(false)
    setRecordCounts(undefined)
    void fetchHrLifecycleOverview(controller.signal).then((value) => {
      if (!controller.signal.aborted) setOverview(value)
    }).catch(() => {
      if (!controller.signal.aborted) { setOverview(undefined); setError(true) }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    void fetchHumanRecordCounts(controller.signal, (value) => {
      if (!controller.signal.aborted) setRecordCounts(value)
    }).then((value) => {
      if (!controller.signal.aborted) setRecordCounts(value)
    }).catch((countsError: unknown) => {
      if (!controller.signal.aborted) {
        console.warn('[yuanshu] human record counts failed', countsError)
        setRecordCounts(humanRecordFailureCounts())
      }
    })
    void fetchHrSchema(controller.signal).then((value) => {
      if (!controller.signal.aborted) setSchemaMap(parseHrSchemaMap(value))
    }).catch((schemaError: unknown) => {
      if (!controller.signal.aborted) console.warn('[yuanshu] human schema failed', schemaError)
    })
    return () => { controller.abort() }
  }, [])
  const board = useMemo(() => humanBoard(overview), [overview])
  const decision = useMemo(() => humanDecisionBoard(board, decisionSnapshot, month, mode), [board, decisionSnapshot, month, mode])
  const updated = decisionSnapshot?.updated ? new Date(decisionSnapshot.updated).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' }) : undefined
  const group = HR_RESOURCE_GROUPS.find(item => item.tab === view)
  const resource = group === undefined ? undefined : resourceByTab[view] ?? group.defaultResource
  const openResource = useCallback((targetTab: HrTabId, targetResource: string | undefined) => {
    setView(targetTab)
    if (targetResource !== undefined) setResourceByTab(previous => ({ ...previous, [targetTab]: targetResource }))
  }, [])
  const changeView = useCallback((value: string) => { if (isHrTabId(value)) setView(value) }, [])
  const changeHomeView = useCallback((value: string) => { if (isHomeViewId(value)) setHomeView(value) }, [])
  const changeProjectView = useCallback((value: string) => { if (isProjectViewId(value)) setProjectView(value) }, [])
  const openFlow = useCallback(() => { setFlowOpen(true) }, [])
  const closeFlow = useCallback(() => { setFlowOpen(false) }, [])
  const changeResource = useCallback((id: string) => {
    setResourceByTab(previous => ({ ...previous, [view]: id }))
  }, [view])
  let intro: ReactNode
  if (group?.tab === 'recruit') intro = <HrRecruitIntro counts={recordCounts} />
  else if (group?.tab === 'employee') intro = <>
    <HrEmployeeOverview board={board} loading={loading} error={error} />
    {resource === 'contracts' && <HrContractDueNotice board={board} />}
  </>
  else if (group?.tab === 'performance') intro = <HrPerformanceIntro counts={recordCounts} />
  else if (group?.tab === 'payroll') intro = <HrPayrollIntro payroll={decision.payroll} month={decision.month} />
  else if (group?.tab === 'exit') intro = <HrExitIntro board={board} counts={recordCounts} />
  return <div className={css.page}>
    <div className={styles.heading}>
      <ManagementTabs label="人力工作台信息范围" value={view} variant="segmented"
        onChange={changeView} items={VIEWS} />
      {view === 'projects' && <ManagementPeriodControls month={month} mode={mode} onMonth={setMonth} onMode={setMode} updated={updated} />}
      {view === 'lifecycle' && <Button size="sm" variant="outline" onClick={openFlow}>业务图谱</Button>}
    </div>
    <div className={`${css.scroll}${view === 'lifecycle' || group !== undefined ? ` ${css.fillScroll}` : ''}`}
      role="tabpanel" aria-label={VIEWS.find(item => item.id === view)?.label ?? '人力工作台'} key={view}>
      {view === 'home' && <>
        <ManagementTabs label="工作台视图" value={homeView} variant="segmented" onChange={changeHomeView} items={HOME_VIEWS} />
        {homeView === 'overview' && <HomeMineView board={board} records={humanRecordItems(recordCounts)}
          loading={loading} error={error} onOpen={openResource} />}
        {homeView === 'analysis' && <HomeAnalysisView board={board} records={humanRecordItems(recordCounts)}
          loading={loading} recordsLoading={recordCounts === undefined} error={error} decision={decision} />}
        {homeView === 'flow' && <RoleBusinessFlow role="hr" />}
      </>}
      {view === 'lifecycle' && <HrStageWorkbench board={board} counts={recordCounts} loading={loading} error={error}
        onOpen={openResource} onOpenFlow={openFlow} onAskAssistant={onAskAssistant} />}
      {group !== undefined && resource !== undefined && (
        <HrResourcePanel key={resource} resources={group.resources} resource={resource}
          schema={schemaMap[resource]} onResourceChange={changeResource}
          intro={intro} onAskAssistant={onAskAssistant} />
      )}
      {view === 'projects' && <>
        <ManagementTabs label="项目投入视图" value={projectView} variant="segmented" onChange={changeProjectView} items={PROJECT_VIEWS} />
        {projectView === 'labor' && <>
          <p className={css.explanation}>{`${decision.month} 工时与计价成本；人员分配为当前快照`}</p>
          <HumanDecisionScreen board={decision} section="projects" />
        </>}
        {projectView === 'equipment' && <EquipmentHoursPanel />}
      </>}
    </div>
    {flowOpen && <HrBusinessFlowGraph onClose={closeFlow} />}
  </div>
}
