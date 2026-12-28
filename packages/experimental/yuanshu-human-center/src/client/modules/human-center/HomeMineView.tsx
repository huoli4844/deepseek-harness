/** 人力工作台首页展示：按统一分区组织指挥区、指标带、主工作区两栏与次级入口区。 */
import { useCallback, useState } from 'react'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanDecisionBoard } from './decision-model.ts'
import type { HumanBoard, HumanRecordItem } from './model.ts'
import { humanCrossDomainIssues, humanOpsKpis, humanOpsShortcuts } from './home-ops-viewmodel.ts'
import { hrHomeTodoGroups, hrHomeTodoOwnershipGroups } from './home-todos-viewmodel.ts'
import type { HrHomeTodoRowsState } from './home-todos-viewmodel.ts'
import type { HrTodoArchiveEntry, HrTodoArchiveResult } from './home-todos-archive.ts'
import { hrHomeTodoActiveGroups, hrHomeTodoSummaryCounts } from './home-todos-filter.ts'
import type { HumanRoleStats } from './role-stats-source.ts'
import type { HrNodeCalendarHorizon, HrNodeCalendarKind } from './hr-node-calendar-viewmodel.ts'
import { hrNodeCalendarModel } from './hr-node-calendar-viewmodel.ts'
import {
  beijingDateText, HR_WORKBENCH_QUICK_LINKS, humanExceptionPool, peopleInvestmentKpis, workbenchDateLabel,
  workbenchIdentityLabel, workbenchSummaryText,
} from './hr-workbench-viewmodel.ts'
import type { HrResourceSchema, HrTabId } from './hr-resource-model.ts'
import { HrExceptionPool } from './HrExceptionPool.tsx'
import { HrHomeTodos } from './HrHomeTodos.tsx'
import { HrQuickActions } from './HrQuickActions.tsx'
import { HrNodeCalendar } from './HrNodeCalendar.tsx'
import { HrWorkbenchHeader } from './HrWorkbenchHeader.tsx'
import { HrWorkbenchQuickLinks } from './HrWorkbenchQuickLinks.tsx'
import css from './human-ops-overview.module.css'
import wbCss from './human-workbench.module.css'
import layout from './human-workbench-layout.module.css'
import tiles from './human-workbench-tiles.module.css'

/** 首页只保留 HRBP 每天最先关注的四个核心数字，其余指标留在人力分析与各业务域。 */
const CORE_KPI_IDS: ReadonlySet<string> = new Set(['headcount', 'pending-onboard', 'probation', 'departures-month'])

/**
 * 渲染人力工作台首页；所有指标、待办与节点来自生命周期概览和单据记录，缺数保持占位。
 * @param props - 看板模型、单据计数、待办读取状态、加载/失败状态与跳转回调。
 * @returns 人力工作台首页。
 */
export function HomeMineView({
  board, records, decision, schemaMap, schemaLoading = false, loading = false, error = false, todo, identity, roleStats,
  onOpen, onOpenView, onOpenRecord, onOpenProjects, onStatusAction, onClaim, onBatchArchive, onOpenEmployee, onQuickSaved,
}: {
  readonly board: HumanBoard
  readonly records?: readonly HumanRecordItem[] | undefined
  readonly decision?: HumanDecisionBoard | undefined
  /** 通过 schema 读取单据状态字典与字段中文名，用于生成今日待办与节点日历；缺省时不展示待办区。 */
  readonly schemaMap?: Readonly<Record<string, HrResourceSchema>> | undefined
  /** 单据字段契约仍在读取时为 true。 */
  readonly schemaLoading?: boolean | undefined
  readonly loading?: boolean | undefined
  readonly error?: boolean | undefined
  /** 待办与节点日历的行数据、读取状态与展开控制；由首页容器读取后传入。 */
  readonly todo?: HrHomeTodoRowsState | undefined
  /** 当前员工身份状态；用于把有归属字段的待办匹配为“我的待办”。 */
  readonly identity?: PersonalAccess | undefined
  /** 组织成员角色统计，附带成员最小档案，用于把当前员工标识展示为姓名与角色。 */
  readonly roleStats?: HumanRoleStats | undefined
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  /** 打开业务域办理视图并携带初始状态筛选。 */
  readonly onOpenView?: ((tab: HrTabId, view: string, status?: string) => void) | undefined
  /** 按单据编号直接定位台账记录。 */
  readonly onOpenRecord?: ((resource: string, keyword?: string, recordId?: number | string) => void) | undefined
  /** 打开人员投入与负荷视图。 */
  readonly onOpenProjects?: (() => void) | undefined
  /** 提交待办单据的状态流转；成功后重新拉取待办队列。 */
  readonly onStatusAction?: ((resource: string, recordId: string, field: string, value: string) => Promise<void>) | undefined
  /** 认领公共待办为当前员工负责。 */
  readonly onClaim?: ((resource: string, recordId: string, field: string, userId: number) => Promise<void>) | undefined
  /** 批量归档历史积压待办。 */
  readonly onBatchArchive?: ((entries: readonly HrTodoArchiveEntry[]) => Promise<HrTodoArchiveResult>) | undefined
  /** 打开员工 360；缺省或传入 undefined 表示只打开视图不预选员工。 */
  readonly onOpenEmployee?: ((employeeKey?: string) => void) | undefined
  /** 快捷办理保存成功后刷新首页待办与生命周期数据。 */
  readonly onQuickSaved?: (() => void) | undefined
}) {
  const [calendarHorizon, setCalendarHorizon] = useState<HrNodeCalendarHorizon>(30)
  const [calendarKind, setCalendarKind] = useState<HrNodeCalendarKind | 'all'>('all')
  const kpis = humanOpsKpis(board).filter(kpi => CORE_KPI_IDS.has(kpi.id))
  const exceptions = humanExceptionPool(board)
  const shortcuts = humanOpsShortcuts(records)
  const crossDomain = humanCrossDomainIssues(decision)
  const today = todo?.today ?? beijingDateText()
  const currentUserId = identity?.state === 'ready' ? identity.userId : undefined
  const groups = todo === undefined || schemaMap === undefined
    ? [] : hrHomeTodoGroups({ rows: todo.rows, schemaMap, today: todo.today, currentUserId })
  const statusValues = todo === undefined ? [] : Object.values(todo.statuses)
  const pending = statusValues.some(status => status === 'loading') || schemaLoading
  const loaded = schemaLoading ? 0 : statusValues.filter(status => status === 'ready').length
  const failedTodos = statusValues.filter(status => status === 'failure').length
  const todoCounts = hrHomeTodoSummaryCounts(groups)
  const split = hrHomeTodoOwnershipGroups(hrHomeTodoActiveGroups(groups))
  const mineTodos = split.mine.reduce((sum, group) => sum + group.count, 0)
  const publicTodos = split.public.reduce((sum, group) => sum + group.count, 0)
  const summary = todo === undefined ? undefined : workbenchSummaryText({
    loaded: loaded > 0 && !pending, pending, total: todoCounts.active, overdue: todoCounts.overdue,
    todayDue: todoCounts.todayDue, failed: failedTodos, history: todoCounts.history,
    mine: mineTodos, publicCount: publicTodos,
  })
  const profile = identity?.state === 'ready'
    ? roleStats?.profiles?.find(item => item.id === identity.userId) : undefined
  const calendar = todo === undefined ? undefined : hrNodeCalendarModel({
    rows: todo.rows, schemaMap: schemaMap ?? {}, today: todo.today, horizonDays: calendarHorizon,
    ...(calendarKind === 'all' ? {} : { kinds: [calendarKind] }),
  })
  const openNewRequest = useCallback(() => { onOpen?.('recruit', 'onboarding-requests') }, [onOpen])
  const openQuickView = useCallback((tab: HrTabId, view: string, status?: string): void => {
    if (tab === 'employee' && view === 'view:employee-profile' && onOpenEmployee !== undefined) {
      onOpenEmployee()
      return
    }
    onOpenView?.(tab, view, status)
  }, [onOpenEmployee, onOpenView])
  const open = (tab: HrTabId, resource: string | undefined): void => { onOpen?.(tab, resource) }
  const openKpi = (kpi: ReturnType<typeof humanOpsKpis>[number]): void => {
    if (kpi.view !== undefined && onOpenView !== undefined) onOpenView(kpi.tab, kpi.view, kpi.status)
    else open(kpi.tab, kpi.resource)
  }
  return <div className={`${css.root} ${wbCss.root}`} aria-label="人力工作台">
    {error && <p className={css.alert} role="alert">员工生命周期概览读取失败，请刷新重试。</p>}
    <HrWorkbenchHeader dateLabel={workbenchDateLabel(today)} identityLabel={workbenchIdentityLabel(identity, profile)}
      scopeLabel="数据范围：当前租户全部可见数据" summary={summary} onRefresh={todo?.onRetry}
      onNewRequest={onOpen === undefined ? undefined : openNewRequest} />
    {schemaMap !== undefined && <HrQuickActions title="HRBP 快捷办理"
      description="候选人、招聘录用、入职、转岗/调部门、绩效与离职常用动作；保存后自动刷新待办与指标。"
      schemaMap={schemaMap} onSaved={onQuickSaved}
      actions={[
        { id: 'quick-candidate', label: '新增候选人', resource: 'candidates',
          description: '登记候选人基本信息、应聘岗位与招聘来源。',
          includeFields: ['candidate_no', 'name', 'position_id', 'request_id', 'source', 'contact_phone', 'email',
            'privacy_consented_at', 'privacy_consent_file_id', 'resume_file_id', 'notes'] },
        { id: 'quick-offer', label: '创建录用单', resource: 'offers',
          description: '为候选人创建录用单并登记岗位、薪酬与计划到岗日期。',
          includeFields: ['candidate_id', 'offer_no', 'application_id', 'position_id', 'planned_start_date',
            'proposed_salary_cents', 'salary_band_cents', 'salary_basis', 'expiration_date'] },
        { id: 'quick-onboarding-request', label: '发起入职需求', resource: 'onboarding-requests',
          description: '登记需求部门、岗位、编制人数与期望到岗日期。',
          includeFields: ['request_no', 'department_id', 'position_id', 'headcount', 'planned_start_date',
            'employment_type', 'job_grade', 'hr_owner_user_id', 'hiring_manager_user_id', 'responsibilities'] },
        { id: 'quick-change', label: '发起转岗/调部门', resource: 'employee-changes',
          description: '为员工发起调岗或部门调整申请。',
          includeFields: ['employee_id', 'change_no', 'change_type', 'effective_date', 'target_department_id',
            'target_position_id', 'target_manager_user_id', 'handover_notes'],
          initialValues: { change_type: 'TRANSFER', effective_date: today } },
        { id: 'quick-performance', label: '录入绩效结果', resource: 'performance-results',
          description: '为员工录入绩效周期、校准分与绩效系数。',
          includeFields: ['employee_id', 'cycle_id', 'calibration_score', 'coefficient', 'calibration_reason',
            'veto_flag', 'spread_warning', 'feedback_note'] },
        { id: 'quick-offboarding', label: '发起离职', resource: 'offboardings',
          description: '登记离职类型、申请日期与最后工作日。',
          includeFields: ['employee_id', 'offboarding_no', 'offboarding_type', 'applied_at', 'last_work_date',
            'notice_days', 'legal_review_ref'],
          initialValues: { offboarding_type: 'RESIGNATION', applied_at: today } },
      ]} />}
    <section className={layout.kpiSection} aria-label="人力关键指标">
      <div className={layout.kpiStrip}>
        {kpis.map(kpi => <button type="button" key={kpi.id} className={layout.kpiCard} data-tone={kpi.tone}
          disabled={onOpen === undefined && onOpenView === undefined} onClick={() => { openKpi(kpi) }}>
          <span className={layout.kpiLabel}><span className={layout.kpiDot} aria-hidden />{kpi.label}</span>
          <strong className={layout.kpiValue}>{kpi.value ?? '— — —'}</strong>
          <small className={layout.kpiNote}>
            {kpi.value === undefined
              ? (loading ? '正在读取 · 来源：员工生命周期概览' : kpi.missingNote)
              : kpi.detail}
          </small>
        </button>)}
      </div>
      {loading && <span className={css.loading} role="status">正在读取生命周期概览…</span>}
    </section>
    <div className={layout.workspace}>
      <div className={layout.column}>
        {todo !== undefined && schemaMap !== undefined && <HrHomeTodos groups={groups} statuses={todo.statuses}
          schemaPending={schemaLoading} today={todo.today} identity={identity} expanded={todo.expanded}
          onToggleExpand={todo.onToggleExpand} onRetry={todo.onRetry} onOpen={onOpen}
          onOpenRecord={onOpenRecord} onStatusAction={onStatusAction} onClaim={onClaim}
          onBatchArchive={onBatchArchive} onOpenEmployee={onOpenEmployee} />}
        <HrExceptionPool items={exceptions} onOpen={onOpen} />
        {crossDomain.length > 0 && <section className={wbCss.panel} aria-label="跨业务域关注">
          <header className={wbCss.panelHeader}>
            <div>
              <h2>跨业务域关注</h2>
              <span>来自项目投入与工资批次数据 · 非个人待办</span>
            </div>
          </header>
          <div className={tiles.issueList}>
            {crossDomain.map(issue => <article key={issue.key} className={css.issueCard} data-tone={issue.tone}>
              <strong>{issue.title}</strong>
              <p>{issue.fact}</p>
              <small>{issue.action}</small>
            </article>)}
          </div>
        </section>}
      </div>
      <div className={layout.column}>
        {todo !== undefined && calendar !== undefined && <HrNodeCalendar model={calendar} pending={pending}
          readyResources={loaded} onOpen={onOpen} onOpenRecord={onOpenRecord}
          horizon={calendarHorizon} selectedKind={calendarKind}
          onHorizonChange={setCalendarHorizon} onKindChange={setCalendarKind} />}
        <HrWorkbenchQuickLinks links={HR_WORKBENCH_QUICK_LINKS} resources={shortcuts}
          onOpen={onOpen} onOpenView={openQuickView} />
        {decision !== undefined && <section className={wbCss.panel} aria-label="人员投入与负荷">
          <header className={wbCss.panelHeader}>
            <div>
              <h2>人员投入与负荷</h2>
              <span>当前分配快照与所选期间已批准工时 · 来源：项目成员与工时记录</span>
            </div>
            {onOpenProjects !== undefined && <button type="button" className={css.todoAction}
              onClick={onOpenProjects}>查看人员投入与负荷</button>}
          </header>
          <div className={tiles.miniGrid}>
            {peopleInvestmentKpis(decision.peopleInvestment).map(kpi => <div key={kpi.id}
              className={tiles.miniStat} data-tone={kpi.tone}>
              <span>{kpi.label}</span>
              <strong>{kpi.value ?? '— — —'}</strong>
              <small>{kpi.detail}</small>
            </div>)}
          </div>
          <p className={layout.notice} role={decision.peopleInvestment.recordedHours === 0 ? 'status' : undefined}>
            {decision.peopleInvestment.recordedHours === 0
              ? '当前期间尚无已提交或已批准工时记录，人员工时与“未见工时”暂不判定；请确认项目成员是否已填报工时或数据是否已同步。'
              : '项目账号与员工档案未强关联，暂不能计算全员无项目人员；未见工时不能直接认定闲置。点击指标进入人员投入与负荷视图核对明细。'}
          </p>
        </section>}
      </div>
    </div>
  </div>
}
