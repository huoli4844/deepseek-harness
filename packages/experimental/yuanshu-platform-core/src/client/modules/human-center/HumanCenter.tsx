/** 人力中心容器：统一一级业务域，组合工作台、阶段总览、办理视图、单据台账与项目投入。 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { HrBusinessFlowGraph } from './HrBusinessFlowGraph.tsx'
import { fetchHrLifecycleOverview } from './lifecycle-source.ts'
import type { HrLifecycleOverview } from './lifecycle-source.ts'
import { fetchHumanRoleStats } from './role-stats-source.ts'
import type { HumanRoleStats } from './role-stats-source.ts'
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
import { HrDomainPage } from './HrDomainPage.tsx'
import type { HrDomainSection, HrDomainView } from './HrDomainPage.tsx'
import { HrOrganizationDomain } from './HrOrganizationDomain.tsx'
import { HrDomainNavigationProvider } from './hr-domain-navigation.tsx'
import { HrExitHandoverBoard } from './HrExitHandoverBoard.tsx'
import { HrTerminatedEmployeesView } from './HrTerminatedEmployeesView.tsx'
import { HrEmployeeProfileView } from './HrEmployeeProfileView.tsx'
import { HrEmployeeChanges } from './HrEmployeeChanges.tsx'
import { HrContractTracker } from './HrContractTracker.tsx'
import { HrOnboardingChecklist } from './HrOnboardingChecklist.tsx'
import { HrProbationCalendar } from './HrProbationCalendar.tsx'
import { HrRecruitmentProgress } from './HrRecruitmentProgress.tsx'
import { HrExitIntro, HrRecruitIntro } from './HrTabIntros.tsx'
import { HrPayrollDomain } from './HrPayrollDomain.tsx'
import { HrPerformanceDomain } from './HrPerformanceDomain.tsx'
import { useHrTabScroll } from './useHrTabScroll.ts'
import { HR_RESOURCE_GROUPS } from './hr-resource-model.ts'
import type { HrResourceSchema, HrTabId } from './hr-resource-model.ts'
import type { HrExitEmployeeStatus } from './hr-exit-employees-viewmodel.ts'
import { fetchHrSchema } from './hr-resource-source.ts'
import { parseHrSchemaMap } from './hr-resource-viewmodel.ts'
import css from './human-center.module.css'

type HomeViewId = 'overview' | 'analysis' | 'flow'
type ProjectViewId = 'labor' | 'equipment'

const VIEWS: readonly { readonly id: HrTabId; readonly label: string }[] = [
  { id: 'home', label: '工作台' },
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

function exitStatusOf(value: string | undefined): HrExitEmployeeStatus | undefined {
  return value === 'terminated' || value === 'resigning' || value === 'all' ? value : undefined
}

function isHrTabId(value: string): value is HrTabId {
  return VIEWS.some(item => item.id === value)
}

function isHomeViewId(value: string): value is HomeViewId {
  return value === 'overview' || value === 'analysis' || value === 'flow'
}

function isProjectViewId(value: string): value is ProjectViewId {
  return value === 'labor' || value === 'equipment'
}

type LedgerFocusMap = Readonly<Partial<Record<HrTabId, { readonly keyword: string; readonly nonce: number }>>>

function withoutLedgerFocus(previous: LedgerFocusMap, tab: HrTabId): LedgerFocusMap {
  if (!(tab in previous)) return previous
  const next = { ...previous }
  Reflect.deleteProperty(next, tab)
  return next
}

/** 展示工作台子视图、业务域阶段总览/办理视图/单据台账与项目投入。 */
export function HumanCenter({ onAskAssistant }: {
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
} = {}) {
  const [view, setView] = useState<HrTabId>('home')
  const [homeView, setHomeView] = useState<HomeViewId>('overview')
  const [projectView, setProjectView] = useState<ProjectViewId>('labor')
  const [flowOpen, setFlowOpen] = useState(false)
  const [domainViewByTab, setDomainViewByTab] = useState<Readonly<Partial<Record<HrTabId, string>>>>({})
  const [viewFilterByTab, setViewFilterByTab] = useState<Readonly<Partial<Record<HrTabId, string | undefined>>>>({})
  const [domainPeriods, setDomainPeriods] = useState<Readonly<Partial<Record<'performance' | 'payroll', string>>>>({})
  const [orgDepartmentId, setOrgDepartmentId] = useState<number>()
  const [orgCollapsed, setOrgCollapsed] = useState<ReadonlySet<number>>(() => new Set())
  const [resourceByTab, setResourceByTab] = useState<Readonly<Partial<Record<HrTabId, string>>>>({})
  const [sectionByTab, setSectionByTab] = useState<Readonly<Partial<Record<HrTabId, HrDomainSection>>>>({})
  const [ledgerFocusByTab, setLedgerFocusByTab] = useState<LedgerFocusMap>({})
  const { scrollRef, contentScrollRef, saveForLeave } = useHrTabScroll(view)
  const [schemaMap, setSchemaMap] = useState<Readonly<Record<string, HrResourceSchema>>>({})
  const [mode, setMode] = useState<ManagementPeriod>('month')
  const [month, setMonth] = useState(() => financeMonths(new Date()).at(-1) ?? '')
  const [decisionSnapshot, setDecisionSnapshot] = useState<HumanDecisionSnapshot>()
  const [overview, setOverview] = useState<HrLifecycleOverview>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [recordCounts, setRecordCounts] = useState<readonly HumanRecordCount[]>()
  const [roleStats, setRoleStats] = useState<HumanRoleStats>()
  const [roleLoading, setRoleLoading] = useState(true)
  const [roleError, setRoleError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    setRoleLoading(true)
    setRoleError(false)
    void fetchHumanRoleStats(controller.signal).then((value) => {
      if (!controller.signal.aborted) setRoleStats(value)
    }).catch((roleFailure: unknown) => {
      if (controller.signal.aborted) return
      console.warn('[yuanshu] human role stats failed', roleFailure)
      setRoleStats(undefined)
      setRoleError(true)
    }).finally(() => {
      if (!controller.signal.aborted) setRoleLoading(false)
    })
    return () => { controller.abort() }
  }, [])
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
    saveForLeave(targetTab)
    setView(targetTab)
    setSectionByTab(previous => ({ ...previous, [targetTab]: targetResource === undefined ? 'overview' : 'ledger' }))
    if (targetResource !== undefined) setResourceByTab(previous => ({ ...previous, [targetTab]: targetResource }))
    setLedgerFocusByTab(previous => withoutLedgerFocus(previous, targetTab))
  }, [saveForLeave])
  const openDomainView = useCallback((targetTab: HrTabId, targetView: string, status?: string) => {
    saveForLeave(targetTab)
    setView(targetTab)
    setSectionByTab(previous => ({ ...previous, [targetTab]: 'views' }))
    setDomainViewByTab(previous => ({ ...previous, [targetTab]: targetView }))
    setViewFilterByTab(previous => ({ ...previous, [targetTab]: status }))
  }, [saveForLeave])
  const openRecord = useCallback((resource: string, keyword?: string) => {
    const target = HR_RESOURCE_GROUPS.find(group => group.resources.some(item => item.id === resource))
    if (target === undefined) return
    saveForLeave(target.tab)
    setView(target.tab)
    setResourceByTab(previous => ({ ...previous, [target.tab]: resource }))
    setSectionByTab(previous => ({ ...previous, [target.tab]: 'ledger' }))
    setLedgerFocusByTab(previous => ({ ...previous, [target.tab]: { keyword: keyword ?? '', nonce: Date.now() } }))
  }, [saveForLeave])
  const changeView = useCallback((value: string) => {
    if (!isHrTabId(value) || value === view) return
    saveForLeave(value)
    setView(value)
  }, [view, saveForLeave])
  const changeDomainView = useCallback((value: string) => {
    setDomainViewByTab(previous => ({ ...previous, [view]: value }))
    setViewFilterByTab(previous => ({ ...previous, [view]: undefined }))
  }, [view])
  const changePerformancePeriod = useCallback((value: string) => {
    setDomainPeriods(previous => ({ ...previous, performance: value }))
  }, [])
  const changePayrollPeriod = useCallback((value: string) => {
    setDomainPeriods(previous => ({ ...previous, payroll: value }))
  }, [])
  const changeHomeView = useCallback((value: string) => { if (isHomeViewId(value)) setHomeView(value) }, [])
  const changeProjectView = useCallback((value: string) => { if (isProjectViewId(value)) setProjectView(value) }, [])
  const changeSection = useCallback((value: string) => {
    setSectionByTab(previous => ({ ...previous, [view]: value as HrDomainSection }))
    if (value === 'ledger') setLedgerFocusByTab(previous => withoutLedgerFocus(previous, view))
  }, [view])
  const openFlow = useCallback(() => { setFlowOpen(true) }, [])
  const closeFlow = useCallback(() => { setFlowOpen(false) }, [])
  const changeResource = useCallback((id: string) => {
    setResourceByTab(previous => ({ ...previous, [view]: id }))
    setLedgerFocusByTab(previous => withoutLedgerFocus(previous, view))
  }, [view])
  const stageOverview = <HrStageWorkbench board={board} counts={recordCounts} loading={loading} error={error}
    onOpen={openResource} onOpenFlow={openFlow} onAskAssistant={onAskAssistant} />
  const domainOverview: ReactNode = group?.tab === 'recruit'
    ? <HrRecruitIntro counts={recordCounts} />
    : group?.tab === 'employee'
      ? stageOverview
      : group?.tab === 'exit'
        ? <HrExitIntro board={board} counts={recordCounts} />
        : undefined
  const views: readonly HrDomainView[] = group?.tab === 'recruit'
    ? [{ id: 'view:recruitment-progress', label: '招聘进展', content: <HrRecruitmentProgress schemaMap={schemaMap} /> }]
    : group?.tab === 'employee'
      ? [
        { id: 'view:employee-profile', label: '员工档案', content: <HrEmployeeProfileView
          key={`profile-${viewFilterByTab.employee ?? ''}`} schemaMap={schemaMap}
          initialStatus={viewFilterByTab.employee} /> },
        { id: 'view:onboarding-checklist', label: '入职办理清单', content: <HrOnboardingChecklist schemaMap={schemaMap} /> },
        { id: 'view:contract-tracker', label: '合同到期跟踪', content: <HrContractTracker schemaMap={schemaMap} /> },
        { id: 'view:employee-changes', label: '员工变动对照', content: <HrEmployeeChanges schemaMap={schemaMap} /> },
        { id: 'view:probation-calendar', label: '试用期届满日历', content: <HrProbationCalendar schemaMap={schemaMap} /> },
      ]
      : group?.tab === 'exit'
        ? [
          { id: 'view:exit-employees', label: '离职人员', content: <HrTerminatedEmployeesView
            key={`exit-employees-${viewFilterByTab.exit ?? ''}`} schemaMap={schemaMap}
            initialStatus={exitStatusOf(viewFilterByTab.exit)} /> },
          { id: 'view:exit-handover', label: '离职交接看板', content: <HrExitHandoverBoard schemaMap={schemaMap} /> },
        ]
        : []
  return <div className={css.page}>
    <div className={styles.heading}>
      <ManagementTabs label="人力工作台信息范围" value={view} variant="segmented"
        onChange={changeView} items={VIEWS} />
      {view === 'projects' && <ManagementPeriodControls month={month} mode={mode} onMonth={setMonth} onMode={setMode} updated={updated} />}
    </div>
    <div className={`${css.scroll}${group !== undefined ? ` ${css.fillScroll}` : ''}`}
      role="tabpanel" aria-label={VIEWS.find(item => item.id === view)?.label ?? '人力工作台'} key={view} ref={scrollRef}>
      {view === 'home' && <>
        <ManagementTabs label="工作台视图" value={homeView} variant="segmented" onChange={changeHomeView} items={HOME_VIEWS} />
        {homeView === 'overview' && <HomeMineView board={board} records={humanRecordItems(recordCounts)}
          decision={decision} schemaMap={schemaMap} loading={loading} error={error}
          onOpen={openResource} onOpenView={openDomainView} onOpenRecord={openRecord} />}
        {homeView === 'analysis' && <HomeAnalysisView board={board} records={humanRecordItems(recordCounts)}
          loading={loading} recordsLoading={recordCounts === undefined} decision={decision}
          roleStats={roleStats} roleLoading={roleLoading} roleError={roleError} />}
        {homeView === 'flow' && <RoleBusinessFlow role="hr" />}
      </>}
      {group !== undefined && resource !== undefined && (
        <HrDomainNavigationProvider value={openRecord}>
          {group.tab === 'organization'
            ? <HrOrganizationDomain key={view} group={group} section={sectionByTab[view] ?? 'overview'}
              onSectionChange={changeSection} resource={resource} onResourceChange={changeResource}
              schemaMap={schemaMap} onAskAssistant={onAskAssistant}
              ledgerKeyword={ledgerFocusByTab[view]?.keyword} ledgerNonce={ledgerFocusByTab[view]?.nonce}
              activeView={domainViewByTab[view]} onActiveViewChange={changeDomainView}
              selectedDepartmentId={orgDepartmentId} onSelectedDepartmentChange={setOrgDepartmentId}
              collapsedDepartmentIds={orgCollapsed} onCollapsedDepartmentIdsChange={setOrgCollapsed}
              contentScrollRef={contentScrollRef} />
            : group.tab === 'performance'
              ? <HrPerformanceDomain key={view} group={group} section={sectionByTab[view] ?? 'overview'}
                onSectionChange={changeSection} resource={resource} onResourceChange={changeResource}
                schemaMap={schemaMap} onAskAssistant={onAskAssistant} counts={recordCounts}
                ledgerKeyword={ledgerFocusByTab[view]?.keyword} ledgerNonce={ledgerFocusByTab[view]?.nonce}
                activeView={domainViewByTab[view]} onActiveViewChange={changeDomainView}
                cycleId={domainPeriods.performance} onCycleChange={changePerformancePeriod}
                contentScrollRef={contentScrollRef} />
              : group.tab === 'payroll'
                ? <HrPayrollDomain key={view} group={group} section={sectionByTab[view] ?? 'overview'}
                  onSectionChange={changeSection} resource={resource} onResourceChange={changeResource}
                  schemaMap={schemaMap} onAskAssistant={onAskAssistant}
                  ledgerKeyword={ledgerFocusByTab[view]?.keyword} ledgerNonce={ledgerFocusByTab[view]?.nonce}
                  activeView={domainViewByTab[view]} onActiveViewChange={changeDomainView}
                  period={domainPeriods.payroll} onPeriodChange={changePayrollPeriod}
                  contentScrollRef={contentScrollRef} />
                : <HrDomainPage key={view} group={group} section={sectionByTab[view] ?? 'overview'}
                  onSectionChange={changeSection} overview={domainOverview} views={views} resource={resource}
                  onResourceChange={changeResource} schemaMap={schemaMap} onAskAssistant={onAskAssistant}
                  ledgerKeyword={ledgerFocusByTab[view]?.keyword} ledgerNonce={ledgerFocusByTab[view]?.nonce}
                  activeView={domainViewByTab[view]} onActiveViewChange={changeDomainView}
                  contentScrollRef={contentScrollRef} />}
        </HrDomainNavigationProvider>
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
