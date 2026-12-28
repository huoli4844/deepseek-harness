/** 人力中心容器：统一一级业务域，组合工作台、阶段总览、办理视图、单据台账与项目投入。 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrBusinessFlowGraph } from './HrBusinessFlowGraph.tsx'
import { fetchHrLifecycleOverview } from './lifecycle-source.ts'
import type { HrLifecycleOverview } from './lifecycle-source.ts'
import { fetchHumanRoleStats } from './role-stats-source.ts'
import type { HumanRoleStats } from './role-stats-source.ts'
import { humanBoard } from './viewmodel.ts'
import { fetchAllHrRecords } from './hr-derived-source.ts'
import { fetchHumanRecordCounts, humanRecordFailureCounts } from './records-source.ts'
import type { HumanRecordCount } from './records-source.ts'
import { humanRecordItems } from './records-viewmodel.ts'
import { loadHumanDecisions } from './decision-source.ts'
import type { HumanDecisionSnapshot } from './decision-model.ts'
import { humanDecisionBoard } from './decision-viewmodel.ts'
import { HumanDecisionScreen } from './HumanDecisionScreen.tsx'
import { HomeAnalysisView } from './HomeAnalysisView.tsx'
import { HrWorkbenchHome } from './HrWorkbenchHome.tsx'
import { ManagementPeriodControls } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ManagementPeriod } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { financeMonths } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrStageWorkbench } from './HrStageWorkbench.tsx'
import { HrEmployeeTodoList } from './HrEmployeeTodoList.tsx'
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
import { HrExitWorkbench } from './HrExitWorkbench.tsx'
import { HrPayrollDomain } from './HrPayrollDomain.tsx'
import { HrPerformanceDomain } from './HrPerformanceDomain.tsx'
import { HrRecordDetailModal } from './HrRecordDetailModal.tsx'
import { useHrTabScroll } from './useHrTabScroll.ts'
import { HR_RESOURCE_GROUPS } from './hr-resource-model.ts'
import type { HrRecordRow, HrResourceSchema, HrTabId } from './hr-resource-model.ts'
import type { HrExitEmployeeStatus } from './hr-exit-employees-viewmodel.ts'
import { fetchHrSchema } from './hr-resource-source.ts'
import { parseHrSchemaMap } from './hr-resource-viewmodel.ts'
import css from './human-center.module.css'

type HomeViewId = 'overview' | 'analysis' | 'flow'

const VIEWS: readonly { readonly id: HrTabId; readonly label: string }[] = [
  { id: 'home', label: '工作台' },
  ...HR_RESOURCE_GROUPS.map(group => ({ id: group.tab, label: group.label })),
  { id: 'projects', label: '人员投入与负荷' },
]

const HOME_VIEWS: readonly { readonly id: HomeViewId; readonly label: string }[] = [
  { id: 'overview', label: '我的工作台' },
  { id: 'analysis', label: '人力分析' },
  { id: 'flow', label: '业务流程' },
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
  const [flowOpen, setFlowOpen] = useState(false)
  const [domainViewByTab, setDomainViewByTab] = useState<Readonly<Partial<Record<HrTabId, string>>>>({})
  const [viewFilterByTab, setViewFilterByTab] = useState<Readonly<Partial<Record<HrTabId, string | undefined>>>>({})
  const [domainPeriods, setDomainPeriods] = useState<Readonly<Partial<Record<'performance' | 'payroll', string>>>>({})
  const [orgDepartmentId, setOrgDepartmentId] = useState<number>()
  const [orgCollapsed, setOrgCollapsed] = useState<ReadonlySet<number> | undefined>(undefined)
  const [resourceByTab, setResourceByTab] = useState<Readonly<Partial<Record<HrTabId, string>>>>({})
  const [sectionByTab, setSectionByTab] = useState<Readonly<Partial<Record<HrTabId, HrDomainSection>>>>({})
  const [ledgerFocusByTab, setLedgerFocusByTab] = useState<LedgerFocusMap>({})
  const [profileFocusKey, setProfileFocusKey] = useState<string>()
  const [recordModal, setRecordModal] = useState<{
    readonly resource: string
    readonly keyword: string
    readonly recordId?: number | string | undefined
  }>()
  const { scrollRef, contentScrollRef, saveForLeave } = useHrTabScroll(view)
  const [schemaMap, setSchemaMap] = useState<Readonly<Record<string, HrResourceSchema>>>({})
  const [schemaLoading, setSchemaLoading] = useState(true)
  const [mode, setMode] = useState<ManagementPeriod>('month')
  const [month, setMonth] = useState(() => financeMonths(new Date()).at(-1) ?? '')
  const [decisionSnapshot, setDecisionSnapshot] = useState<HumanDecisionSnapshot>()
  const [overview, setOverview] = useState<HrLifecycleOverview>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [recordCounts, setRecordCounts] = useState<readonly HumanRecordCount[]>()
  const [dataRevision, setDataRevision] = useState(0)
  const [memberRows, setMemberRows] = useState<readonly HrRecordRow[] | undefined>(undefined)
  const [roleStats, setRoleStats] = useState<HumanRoleStats>()
  const [roleLoading, setRoleLoading] = useState(true)
  const [roleError, setRoleError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void fetchAllHrRecords('members', controller.signal).then((rows) => {
      if (controller.signal.aborted) return
      setMemberRows(rows)
    }).catch((memberError: unknown) => {
      if (!controller.signal.aborted) console.warn('[yuanshu] human member directory failed', memberError)
    })
    return () => { controller.abort() }
  }, [])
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
    }).finally(() => {
      if (!controller.signal.aborted) setSchemaLoading(false)
    })
    return () => { controller.abort() }
  }, [dataRevision])
  const reloadHumanData = useCallback(() => { setDataRevision(value => value + 1) }, [])
  const memberNames = useMemo<ReadonlyMap<number, string>>(() => {
    const names = new Map<number, string>()
    for (const row of memberRows ?? []) {
      const id = Number(row.id)
      const nickname = typeof row.nickname === 'string' ? row.nickname.trim() : ''
      if (Number.isSafeInteger(id) && id > 0 && nickname !== '') names.set(id, nickname)
    }
    return names
  }, [memberRows])
  const board = useMemo(() => humanBoard(overview, memberNames), [overview, memberNames])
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
  const openEmployeeProfile = useCallback((employeeKey?: string) => {
    setProfileFocusKey(employeeKey)
    openDomainView('employee', 'view:employee-profile')
  }, [openDomainView])
  const openLedgerRecord = useCallback((resource: string, keyword?: string) => {
    const target = HR_RESOURCE_GROUPS.find(group => group.resources.some(item => item.id === resource))
    if (target === undefined) return
    saveForLeave(target.tab)
    setView(target.tab)
    setResourceByTab(previous => ({ ...previous, [target.tab]: resource }))
    setSectionByTab(previous => ({ ...previous, [target.tab]: 'ledger' }))
    setLedgerFocusByTab(previous => ({ ...previous, [target.tab]: { keyword: keyword ?? '', nonce: Date.now() } }))
  }, [saveForLeave])
  const openRecord = useCallback((resource: string, keyword?: string, recordId?: number | string) => {
    const target = HR_RESOURCE_GROUPS.find(group => group.resources.some(item => item.id === resource))
    if (target === undefined) return
    if ((keyword !== undefined && keyword.trim() !== '') || recordId !== undefined) {
      setRecordModal({ resource, keyword: keyword ?? '', ...(recordId === undefined ? {} : { recordId }) })
      return
    }
    openLedgerRecord(resource, keyword)
  }, [openLedgerRecord])
  const closeRecordModal = useCallback(() => { setRecordModal(undefined) }, [])
  const openRecordLedger = useCallback((resource: string, keyword?: string) => {
    setRecordModal(undefined)
    openLedgerRecord(resource, keyword)
  }, [openLedgerRecord])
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
  const openProjects = useCallback(() => { changeView('projects') }, [changeView])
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
  const stageOverview = <HrStageWorkbench board={board} counts={recordCounts} members={memberRows}
    loading={loading} error={error} onOpen={openResource} onOpenView={openDomainView}
    onOpenEmployee={openEmployeeProfile} onOpenFlow={openFlow} onAskAssistant={onAskAssistant}
    queue={<HrEmployeeTodoList schemaMap={schemaMap} onOpenEmployee={openEmployeeProfile} />} />
  const domainOverview: ReactNode = group?.tab === 'employee'
    ? stageOverview
    : group?.tab === 'exit'
      ? <HrExitWorkbench board={board} schemaMap={schemaMap} onOpenEmployee={openEmployeeProfile} />
      : undefined
  const views: readonly HrDomainView[] = group?.tab === 'recruit'
    ? [{ id: 'view:recruitment-progress', label: '招聘进展', content: <HrRecruitmentProgress schemaMap={schemaMap} /> }]
    : group?.tab === 'employee'
      ? [
        { id: 'view:employee-profile', label: '员工 360', content: <HrEmployeeProfileView
          key={`profile-${profileFocusKey ?? ''}-${viewFilterByTab.employee ?? ''}`} schemaMap={schemaMap}
          initialStatus={viewFilterByTab.employee} initialSelectedKey={profileFocusKey} /> },
        { id: 'view:onboarding-checklist', label: '入职办理清单', content: <HrOnboardingChecklist schemaMap={schemaMap} /> },
        { id: 'view:contract-tracker', label: '合同到期跟踪', content: <HrContractTracker
          key={`contract-tracker-${viewFilterByTab.employee ?? ''}`} schemaMap={schemaMap}
          initialFocus={viewFilterByTab.employee} /> },
        { id: 'view:employee-changes', label: '员工变动对照', content: <HrEmployeeChanges schemaMap={schemaMap} /> },
        { id: 'view:probation-calendar', label: '试用期届满日历', content: <HrProbationCalendar
          key={`probation-calendar-${viewFilterByTab.employee ?? ''}`} schemaMap={schemaMap}
          initialFocus={viewFilterByTab.employee} /> },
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
    <div className={css.heading}>
      <ManagementTabs label="人力工作台信息范围" value={view} variant="segmented"
        onChange={changeView} items={VIEWS} />
      {view === 'projects' && <ManagementPeriodControls month={month} mode={mode} onMonth={setMonth} onMode={setMode} updated={updated} />}
    </div>
    <div className={`${css.scroll}${group !== undefined ? ` ${css.fillScroll}` : ''}`}
      role="tabpanel" aria-label={VIEWS.find(item => item.id === view)?.label ?? '人力工作台'} key={view} ref={scrollRef}>
      {view === 'home' && <>
        <ManagementTabs label="工作台视图" value={homeView} variant="segmented" onChange={changeHomeView} items={HOME_VIEWS} />
        {homeView === 'overview' && <HrWorkbenchHome board={board} records={humanRecordItems(recordCounts)}
          decision={decision} schemaMap={schemaMap} schemaLoading={schemaLoading} loading={loading} error={error}
          onOpen={openResource} onOpenView={openDomainView} onOpenRecord={openRecord}
          onOpenProjects={openProjects} roleStats={roleStats} onOpenEmployee={openEmployeeProfile}
          onDataChanged={reloadHumanData} />}
        {homeView === 'analysis' && <HomeAnalysisView board={board} loading={loading}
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
        <p className={css.explanation}>{`${decision.month} 人员投入与负荷；分配比例为当前项目成员快照，工时为所选期间记录。`}</p>
        <HumanDecisionScreen board={decision} section="projects" />
      </>}
    </div>
    {flowOpen && <HrBusinessFlowGraph onClose={closeFlow} />}
    {recordModal !== undefined && <HrRecordDetailModal
      key={`${recordModal.resource}-${recordModal.keyword}-${String(recordModal.recordId ?? '')}`}
      resource={recordModal.resource} keyword={recordModal.keyword} recordId={recordModal.recordId}
      schemaMap={schemaMap} onClose={closeRecordModal} onOpenLedger={openRecordLedger} />}
  </div>
}
