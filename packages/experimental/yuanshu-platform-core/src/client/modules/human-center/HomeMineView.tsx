/** 人力工作台首页展示：按统一分区组织指挥区、指标带、主工作区两栏与次级入口区。 */
import { useCallback } from 'react'
import type { PersonalAccess } from '../../shared/personal-identity.ts'
import type { HumanDecisionBoard } from './decision-model.ts'
import type { HumanBoard, HumanRecordItem } from './model.ts'
import { humanCrossDomainIssues, humanOpsKpis, humanOpsShortcuts } from './home-ops-viewmodel.ts'
import { hrHomeTodoGroups, hrHomeTodoOwnershipGroups } from './home-todos-viewmodel.ts'
import type { HrHomeTodoRowsState } from './home-todos-viewmodel.ts'
import { hrNodeCalendarModel } from './hr-node-calendar-viewmodel.ts'
import {
  beijingDateText, HR_WORKBENCH_QUICK_LINKS, humanExceptionPool, peopleInvestmentKpis, workbenchDateLabel,
  workbenchIdentityLabel, workbenchSummaryText,
} from './hr-workbench-viewmodel.ts'
import type { HrResourceSchema, HrTabId } from './hr-resource-model.ts'
import { HrExceptionPool } from './HrExceptionPool.tsx'
import { HrHomeTodos } from './HrHomeTodos.tsx'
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
  board, records, decision, schemaMap, loading = false, error = false, todo, identity, onOpen, onOpenView, onOpenRecord,
  onOpenProjects,
}: {
  readonly board: HumanBoard
  readonly records?: readonly HumanRecordItem[] | undefined
  readonly decision?: HumanDecisionBoard | undefined
  /** 通过 schema 读取单据状态字典与字段中文名，用于生成今日待办与节点日历；缺省时不展示待办区。 */
  readonly schemaMap?: Readonly<Record<string, HrResourceSchema>> | undefined
  readonly loading?: boolean | undefined
  readonly error?: boolean | undefined
  /** 待办与节点日历的行数据、读取状态与展开控制；由首页容器读取后传入。 */
  readonly todo?: HrHomeTodoRowsState | undefined
  /** 当前员工身份状态；用于把有归属字段的待办匹配为“我的待办”。 */
  readonly identity?: PersonalAccess | undefined
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  /** 打开业务域办理视图并携带初始状态筛选。 */
  readonly onOpenView?: ((tab: HrTabId, view: string, status?: string) => void) | undefined
  /** 按单据编号直接定位台账记录。 */
  readonly onOpenRecord?: ((resource: string, keyword?: string) => void) | undefined
  /** 打开人员投入与负荷视图。 */
  readonly onOpenProjects?: (() => void) | undefined
}) {
  const kpis = humanOpsKpis(board).filter(kpi => CORE_KPI_IDS.has(kpi.id))
  const exceptions = humanExceptionPool(board)
  const shortcuts = humanOpsShortcuts(records)
  const crossDomain = humanCrossDomainIssues(decision)
  const today = todo?.today ?? beijingDateText()
  const currentUserId = identity?.state === 'ready' ? identity.userId : undefined
  const groups = todo === undefined || schemaMap === undefined
    ? [] : hrHomeTodoGroups({ rows: todo.rows, schemaMap, today: todo.today, currentUserId })
  const statusValues = todo === undefined ? [] : Object.values(todo.statuses)
  const pending = statusValues.some(status => status === 'loading')
  const loaded = statusValues.filter(status => status === 'ready').length
  const totalTodos = groups.reduce((sum, group) => sum + group.count, 0)
  const overdueTodos = groups.reduce((sum, group) => sum + group.overdueCount, 0)
  const split = hrHomeTodoOwnershipGroups(groups)
  const mineTodos = split.mine.reduce((sum, group) => sum + group.count, 0)
  const publicTodos = split.public.reduce((sum, group) => sum + group.count, 0)
  const summary = todo === undefined ? undefined : workbenchSummaryText({
    loaded: loaded > 0 && !pending, pending, total: totalTodos, overdue: overdueTodos,
    mine: mineTodos, publicCount: publicTodos,
  })
  const calendar = todo === undefined ? undefined : hrNodeCalendarModel({
    rows: todo.rows, schemaMap: schemaMap ?? {}, today: todo.today,
  })
  const openNewRequest = useCallback(() => { onOpen?.('recruit', 'onboarding-requests') }, [onOpen])
  const open = (tab: HrTabId, resource: string | undefined): void => { onOpen?.(tab, resource) }
  const openKpi = (kpi: ReturnType<typeof humanOpsKpis>[number]): void => {
    if (kpi.view !== undefined && onOpenView !== undefined) onOpenView(kpi.tab, kpi.view, kpi.status)
    else open(kpi.tab, kpi.resource)
  }
  return <div className={`${css.root} ${wbCss.root}`} aria-label="人力工作台">
    {error && <p className={css.alert} role="alert">员工生命周期概览读取失败，请刷新重试。</p>}
    <HrWorkbenchHeader dateLabel={workbenchDateLabel(today)} identityLabel={workbenchIdentityLabel(identity)}
      summary={summary} onRefresh={todo?.onRetry}
      onNewRequest={onOpen === undefined ? undefined : openNewRequest} />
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
          today={todo.today} identity={identity} expanded={todo.expanded} onToggleExpand={todo.onToggleExpand}
          onRetry={todo.onRetry} onOpen={onOpen} onOpenRecord={onOpenRecord} />}
        <HrExceptionPool items={exceptions} onOpen={onOpen} />
      </div>
      <div className={layout.column}>
        {todo !== undefined && calendar !== undefined && <HrNodeCalendar model={calendar} pending={pending}
          readyResources={loaded} onOpen={onOpen} onOpenRecord={onOpenRecord} />}
        <HrWorkbenchQuickLinks links={HR_WORKBENCH_QUICK_LINKS} onOpen={onOpen} onOpenView={onOpenView} />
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
          <p className={layout.notice}>
            项目账号与员工档案未强关联，暂不能计算全员无项目人员；未见工时不能直接认定闲置。点击指标进入人员投入与负荷视图核对明细。
          </p>
        </section>}
      </div>
    </div>
    <div className={layout.bottomGrid}>
      <section className={wbCss.panel} aria-label="资源入口">
        <header className={wbCss.panelHeader}>
          <div>
            <h2>资源入口</h2>
            <span>进入各单据台账查看明细</span>
          </div>
        </header>
        <div className={tiles.resourceGrid}>
          {shortcuts.map(shortcut => <button type="button" key={shortcut.id} className={tiles.resourceTile}
            disabled={onOpen === undefined} onClick={() => { open(shortcut.tab, shortcut.resource) }}>
            <span>{shortcut.label}</span>
            <strong>{shortcut.count}</strong>
            <small>查看台账</small>
          </button>)}
        </div>
      </section>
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
  </div>
}
