/** 离职与交接工作台：指标带、全宽离职单队列与分段标签交接任务队列。 */
import { useMemo, useState } from 'react'
import { HrQuickActions } from './HrQuickActions.tsx'
import { hrExitWorkbench } from './hr-exit-workbench-viewmodel.ts'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { beijingDateText } from './hr-workbench-viewmodel.ts'
import type { HumanBoard } from './model.ts'
import { overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import { useHrIdentity } from './useHrIdentity.ts'
import css from './human-center.module.css'
import derivedCss from './hr-derived-views.module.css'
import layout from './human-workbench-layout.module.css'
import wbCss from './human-workbench.module.css'

const RESOURCES = ['offboardings', 'offboarding-tasks', 'post-employment'] as const
const PREVIEW_LIMIT = 10

const PART_LABELS: Readonly<Record<string, string>> = {
  offboardings: '离职单', 'offboarding-tasks': '离职交接', 'post-employment': '离职后跟踪',
}

type HandoverTab = 'mine' | 'public'

/**
 * 渲染离职与交接工作台概览。
 * @param props - 生命周期看板、后台人力 schema 映射、可选的今天日期与打开员工 360 的回调。
 * @returns 离职与交接工作台概览。
 */
export function HrExitWorkbench({ board, schemaMap, today, onOpenEmployee }: {
  readonly board: HumanBoard
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  /** 打开员工 360；缺省时不渲染人员名称跳转。 */
  readonly onOpenEmployee?: ((employeeKey?: string) => void) | undefined
}) {
  const { parts, loading, reload } = useHrOverviewRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const identity = useHrIdentity()
  const [expandedOffboardings, setExpandedOffboardings] = useState(false)
  const [expandedTasks, setExpandedTasks] = useState(false)
  const [selectedTab, setSelectedTab] = useState<HandoverTab>()
  const todayText = today ?? beijingDateText()
  const currentUserId = identity.state === 'ready' ? identity.userId : undefined
  const rows = useMemo<Readonly<Record<string, readonly HrRecordRow[] | undefined>>>(() =>
    Object.fromEntries(Object.entries(parts).flatMap(([resource, part]) =>
      (part.state === 'ready' ? [[resource, part.rows]] : []))), [parts])
  const model = useMemo(() => hrExitWorkbench({ board, rows, schemaMap, today: todayText, currentUserId }),
    [board, rows, schemaMap, todayText, currentUserId])
  const notice = overviewPartNotice(parts, PART_LABELS, '部分离职数据不可用')
  const offboardingReady = parts.offboardings?.state === 'ready'
  const tasksReady = parts['offboarding-tasks']?.state === 'ready'
  // 超期超过 90 天的记录不在主队列刷屏，保留计数提示到首页待办历史积压统一归档。
  const validOffboardings = model.offboardings.filter(item => !item.stale)
  const historyOffboardings = model.offboardings.filter(item => item.stale)
  const validTasks = model.tasks.filter(item => !item.stale)
  const historyTasks = model.tasks.filter(item => item.stale)
  const visibleOffboardings = expandedOffboardings ? validOffboardings : validOffboardings.slice(0, PREVIEW_LIMIT)
  const myTasks = validTasks.filter(item => item.ownership === 'mine')
  const publicTasks = validTasks.filter(item => item.ownership !== 'mine')
  const tab: HandoverTab = selectedTab ?? (identity.state === 'ready' && myTasks.length > 0 ? 'mine' : 'public')
  const activeTasks = tab === 'mine' ? myTasks : publicTasks
  const canExpandTasks = activeTasks.length > PREVIEW_LIMIT
  const visibleTasks = expandedTasks ? activeTasks : activeTasks.slice(0, PREVIEW_LIMIT)
  const mineEmptyGuide = '当前账号未匹配到负责人字段，暂无归入“我的交接任务”的单据。未指定负责人或由他人负责的任务继续作为“岗位公共交接任务”展示，归属字段补齐前暂不支持认领。'
  const identityNote = identity.state === 'loading'
    ? '正在识别当前员工身份…'
    : identity.state === 'denied' ? '当前员工身份权限受限，暂不展示个人交接任务。'
      : identity.state === 'failure' ? '当前员工身份读取失败，暂不展示个人交接任务。'
        : myTasks.length === 0 ? mineEmptyGuide : ''
  const taskEmptyNote = tab === 'mine'
    ? (identityNote !== '' ? identityNote : mineEmptyGuide)
    : '当前没有岗位公共交接任务。'
  const taskScope = tab === 'mine'
    ? `按当前员工匹配：负责人（owner_user_id）· ${String(myTasks.length)} 项`
    : `非个人待办 · 未指定负责人或由他人负责 · ${String(publicTasks.length)} 项`
  const renderTasks = (items: typeof model.tasks) =>
    <div className={derivedCss.tableWrap}>
      <table className={`${derivedCss.table} ${layout.actionTable}`}>
        <thead><tr><th>任务编号</th><th>任务类型</th><th>所属离职单</th><th>负责人</th><th>截止日期</th><th>时限</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>{items.map(item => <tr key={item.key}>
          <td>{item.taskNo}</td>
          <td>{item.taskLabel}</td>
          <td>{item.offboarding}</td>
          <td>{item.owner}</td>
          <td>{item.dueDate ?? '— — —'}</td>
          <td>{item.overdue
            ? <span className={derivedCss.tag} data-tone="danger">{item.timing}</span>
            : item.timing}</td>
          <td>{item.statusLabel}</td>
          <td><button type="button" className={derivedCss.actionButton} disabled={openRecord === undefined}
            onClick={() => { openRecord?.('offboarding-tasks', item.keyword) }}>查看单据</button></td>
        </tr>)}</tbody>
      </table>
    </div>
  return <div className={derivedCss.view}>
    <HrQuickActions title="离职快捷办理"
      description="发起离职单、登记交接任务或离职后跟踪事项；保存后自动刷新离职队列。"
      schemaMap={schemaMap} onSaved={reload}
      actions={[
        { id: 'offboarding', label: '发起离职', resource: 'offboardings',
          description: '登记员工离职类型、申请日期与最后工作日；审批后继续交接、结算与权限回收。',
          includeFields: ['employee_id', 'offboarding_no', 'offboarding_type', 'applied_at', 'last_work_date',
            'notice_days', 'legal_review_ref'],
          initialValues: { offboarding_type: 'RESIGNATION', applied_at: todayText } },
        { id: 'offboarding-task', label: '新增交接任务', resource: 'offboarding-tasks',
          description: '按离职单新增交接任务、负责人、截止日期与证据凭证。',
          includeFields: ['offboarding_id', 'task_no', 'task_type', 'owner_user_id', 'due_date', 'evidence_ref'] },
        { id: 'post-employment', label: '新增离职后跟踪', resource: 'post-employment',
          description: '登记离职后竞业、保密、档案保留与再次录用安排。',
          includeFields: ['employee_id', 'offboarding_id', 'non_compete_flag', 'rehire_eligible',
            'confidentiality_until', 'archive_retention_until', 'cleanup_at', 'status'] },
      ]} />
    {notice !== undefined && <p className={derivedCss.note} role="status">{notice}</p>}
    <section className={layout.kpiSection} aria-label="离职交接关键指标">
      <div className={layout.metaRow}>
        <span className={layout.notice}>指标来自员工生命周期概览与当前账号可见离职单据；离职单、交接任务与离职后跟踪按最后工作日与截止日汇总。</span>
        <button type="button" className={derivedCss.actionButton} disabled={loading} onClick={reload}>刷新</button>
      </div>
      <div className={css.hrIntroGrid}>
        {model.kpis.map(kpi => <div key={kpi.id} className={css.hrIntroStat} data-tone={kpi.tone}>
          <span>{kpi.label}</span>
          <strong>{kpi.value ?? '— — —'}</strong>
          <small>{kpi.detail}</small>
        </div>)}
      </div>
    </section>
    <section className={derivedCss.panel} aria-label="离职单待办">
      <header className={derivedCss.header}>
        <div>
          <h2>离职单待办</h2>
          <p>90 天内待处理的离职单按最后工作日升序排列，超期项标注时限；超期超过 90 天的记录归入历史积压。</p>
        </div>
        {offboardingReady && <div className={derivedCss.toolbar}>
          <span className={layout.pill}>有效 {validOffboardings.length} 项</span>
          {historyOffboardings.length > 0
            && <span className={layout.pill} data-tone="warn">历史积压 {historyOffboardings.length} 项</span>}
          {validOffboardings.length > PREVIEW_LIMIT && <button type="button" className={derivedCss.actionButton}
            onClick={() => { setExpandedOffboardings(value => !value) }}>
            {expandedOffboardings ? '收起' : `展开全部 ${validOffboardings.length} 项`}
          </button>}
        </div>}
      </header>
      {!offboardingReady
        ? <p className={derivedCss.message}>{loading ? '正在读取离职单…' : '离职单读取失败，请刷新重试。'}</p>
        : validOffboardings.length === 0
          ? <p className={derivedCss.message}>当前没有 90 天内的待处理离职单。{historyOffboardings.length > 0
            ? `另有 ${String(historyOffboardings.length)} 项超期超过 90 天的历史积压，请在首页待办“历史积压”核对归档。` : ''}</p>
          : <div className={derivedCss.tableWrap}>
            <table className={`${derivedCss.table} ${layout.actionTable}`}>
              <thead><tr><th>人员</th><th>离职单号</th><th>当前状态</th><th>最后工作日</th><th>时限</th><th>操作</th></tr></thead>
              <tbody>{visibleOffboardings.map(item => <tr key={item.key}>
                <td>{onOpenEmployee !== undefined && item.employeeKey !== undefined
                  ? <button type="button" className={wbCss.employeeLink}
                    onClick={() => { onOpenEmployee(item.employeeKey ?? '') }}>{item.title}</button>
                  : item.title}</td>
                <td>{item.offboardingNo}</td>
                <td>{item.statusLabel}</td>
                <td>{item.lastWorkDate ?? '— — —'}</td>
                <td>{item.overdue
                  ? <span className={derivedCss.tag} data-tone="danger">{item.timing}</span>
                  : item.timing}</td>
                <td><button type="button" className={derivedCss.actionButton} disabled={openRecord === undefined}
                  onClick={() => { openRecord?.('offboardings', item.keyword) }}>查看单据</button></td>
              </tr>)}</tbody>
            </table>
          </div>}
    </section>
    <section className={derivedCss.panel} aria-label="交接任务待办">
      <header className={derivedCss.header}>
        <div>
          <h2>交接任务待办</h2>
          <p>90 天内未完成或未豁免的交接任务按负责人拆分为我的交接任务与岗位公共交接任务，并按截止日期升序排列；超期超过 90 天归入历史积压。</p>
        </div>
        {tasksReady && <div className={derivedCss.toolbar}>
          <span className={layout.pill}>有效 {validTasks.length} 项</span>
          {historyTasks.length > 0 && <span className={layout.pill} data-tone="warn">历史积压 {historyTasks.length} 项</span>}
          {canExpandTasks && <button type="button" className={derivedCss.actionButton}
            onClick={() => { setExpandedTasks(value => !value) }}>
            {expandedTasks ? '收起' : `展开全部 ${activeTasks.length} 项`}
          </button>}
        </div>}
      </header>
      {!tasksReady
        ? <p className={derivedCss.message}>{loading ? '正在读取交接任务…' : '交接任务读取失败，请刷新重试。'}</p>
        : validTasks.length === 0
          ? <p className={derivedCss.message}>当前没有 90 天内的待完成交接任务。{historyTasks.length > 0
            ? `另有 ${String(historyTasks.length)} 项超期超过 90 天的历史积压，请在首页待办“历史积压”核对归档。` : ''}</p>
          : <>
            <div className={layout.subTabs} role="tablist" aria-label="交接任务分类">
              <button type="button" role="tab" aria-selected={tab === 'mine'}
                className={tab === 'mine' ? layout.subTabActive : layout.subTab}
                onClick={() => { setSelectedTab('mine') }}>我的交接任务 {myTasks.length}</button>
              <button type="button" role="tab" aria-selected={tab === 'public'}
                className={tab === 'public' ? layout.subTabActive : layout.subTab}
                onClick={() => { setSelectedTab('public') }}>岗位公共交接任务 {publicTasks.length}</button>
            </div>
            <div className={layout.tabPanel} role="tabpanel"
              aria-label={tab === 'mine' ? '我的交接任务' : '岗位公共交接任务'}>
              <p className={layout.tabScope}>{taskScope}</p>
              {visibleTasks.length === 0
                ? <p className={derivedCss.message}>{taskEmptyNote}</p>
                : renderTasks(visibleTasks)}
            </div>
            <p className={derivedCss.hint}>交接任务按后台 schema 的 owner_user_id（负责人）字段匹配当前员工；未指定负责人或由他人负责的任务继续作为岗位公共待办展示。</p>
          </>}
      {tasksReady && historyTasks.length > 0 && <p className={derivedCss.hint}>
        另有 {historyTasks.length} 项超期超过 90 天的历史交接任务，请在首页待办“历史积压”核对归档。
      </p>}
    </section>
    <p className={derivedCss.hint}>
      权限回收与结算进度在「离职交接看板」逐项核对；离职后跟踪条目在对应办理视图与台账查看。
    </p>
  </div>
}
