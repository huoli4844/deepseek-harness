/** 员工全生命周期待办清单：按有效与历史积压拆分，用分段标签切换“我的待办”“岗位公共待办”与“历史积压”，支持直达员工 360。 */
import { useMemo, useState } from 'react'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import { hrEmployeeTodoModel } from './hr-employee-todo-viewmodel.ts'
import type { HrEmployeeTodoItem } from './hr-employee-todo-viewmodel.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { beijingDateText } from './hr-workbench-viewmodel.ts'
import { overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import { useHrIdentity } from './useHrIdentity.ts'
import derivedCss from './hr-derived-views.module.css'
import layout from './human-workbench-layout.module.css'
import wbCss from './human-workbench.module.css'

const RESOURCES = ['contracts', 'probation-reviews', 'onboarding-tasks', 'employee-changes'] as const

const PART_LABELS: Readonly<Record<string, string>> = {
  contracts: '劳动合同', 'probation-reviews': '试用评估', 'onboarding-tasks': '入职任务', 'employee-changes': '员工变动',
}

const PREVIEW_LIMIT = 10

type EmployeeTodoTab = 'mine' | 'public' | 'history'

/**
 * 渲染员工全生命周期待办清单，按当前员工身份拆分个人待办与岗位公共待办，超期超过 90 天归入历史积压。
 * @param props - 后台人力 schema 映射、可选的今天日期与打开员工 360 的回调。
 * @returns 员工待办清单区块。
 */
export function HrEmployeeTodoList({ schemaMap, today, onOpenEmployee }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  /** 打开员工 360；缺省时不渲染对象名称跳转。 */
  readonly onOpenEmployee?: ((employeeKey?: string) => void) | undefined
}) {
  const { parts, loading } = useHrOverviewRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const identity = useHrIdentity()
  const [expanded, setExpanded] = useState(false)
  const [selectedTab, setSelectedTab] = useState<EmployeeTodoTab>()
  const todayText = today ?? beijingDateText()
  const currentUserId = identity.state === 'ready' ? identity.userId : undefined
  const rows = useMemo<Readonly<Record<string, readonly HrRecordRow[] | undefined>>>(() =>
    Object.fromEntries(Object.entries(parts).flatMap(([resource, part]) =>
      (part.state === 'ready' ? [[resource, part.rows]] : []))), [parts])
  const model = useMemo(() => hrEmployeeTodoModel({ rows, schemaMap, today: todayText, currentUserId }),
    [rows, schemaMap, todayText, currentUserId])
  const readyCount = Object.values(parts).filter(part => part.state === 'ready').length
  const notice = overviewPartNotice(parts, PART_LABELS, '部分员工单据不可用')
  const validTodos = model.todos.filter(item => !item.stale)
  const historyTodos = model.todos.filter(item => item.stale)
  const myTodos = validTodos.filter(item => item.ownership === 'mine')
  const publicTodos = validTodos.filter(item => item.ownership !== 'mine')
  const tab: EmployeeTodoTab = selectedTab ?? (identity.state === 'ready' && myTodos.length > 0 ? 'mine'
    : publicTodos.length > 0 ? 'public' : historyTodos.length > 0 ? 'history' : 'public')
  const activeTodos = tab === 'mine' ? myTodos : tab === 'history' ? historyTodos : publicTodos
  const canExpand = activeTodos.length > PREVIEW_LIMIT
  const visible = expanded ? activeTodos : activeTodos.slice(0, PREVIEW_LIMIT)
  const mineEmptyGuide = '当前账号未匹配到负责人字段，暂无归入“我的待办”的员工事项。合同、试用评估与员工变动暂无负责人字段，暂不支持认领；可在“岗位公共待办”查看，入职任务可在首页待办认领。'
  const identityNote = identity.state === 'loading'
    ? '正在识别当前员工身份…'
    : identity.state === 'denied' ? '当前员工身份权限受限，暂不展示个人待办。'
      : identity.state === 'failure' ? '当前员工身份读取失败，暂不展示个人待办。'
        : myTodos.length === 0 ? mineEmptyGuide : ''
  const emptyNote = tab === 'mine'
    ? (identityNote !== '' ? identityNote : mineEmptyGuide)
    : tab === 'history' ? '当前没有历史积压的员工待办事项。'
      : `当前没有岗位公共员工待办事项。${historyTodos.length > 0 ? `另有 ${String(historyTodos.length)} 项历史积压，请切换到“历史积压”核对。` : ''}`
  const scopeText = tab === 'mine'
    ? `有效待办 · 按当前员工匹配：入职任务·负责人（owner_user_id）· ${String(myTodos.length)} 项`
    : tab === 'history'
      ? `超期超过 90 天的历史积压 · 共 ${String(historyTodos.length)} 项 · 请回首页待办批量归档或进入对应台账逐条处理`
      : `有效公共待办 · 未指定负责人、由他人负责或暂无归属字段 · ${String(publicTodos.length)} 项`
  const renderTable = (items: readonly HrEmployeeTodoItem[]) =>
    <div className={derivedCss.tableWrap}>
      <table className={`${derivedCss.table} ${layout.actionTable}`}>
        <thead><tr><th>类型</th><th>对象</th><th>事项</th><th>操作</th></tr></thead>
        <tbody>{items.map(item => <tr key={item.key}>
          <td><span className={derivedCss.tag} data-tone={item.tone === 'warn' ? 'warn' : undefined}>{item.type}</span></td>
          <td>{onOpenEmployee !== undefined && item.employeeKey !== undefined
            ? <button type="button" className={wbCss.employeeLink}
              onClick={() => { onOpenEmployee(item.employeeKey ?? '') }}>{item.target}</button>
            : item.target}</td>
          <td>{item.detail}
            {item.ownerField !== undefined && item.ownerLabel !== undefined && ` · ${item.ownerField} ${item.ownerLabel}`}</td>
          <td><button type="button" className={derivedCss.actionButton} disabled={openRecord === undefined}
            onClick={() => { openRecord?.(item.resource, item.keyword) }}>{item.actionLabel}</button></td>
        </tr>)}</tbody>
      </table>
    </div>
  return <div className={derivedCss.view}>
    <section className={derivedCss.panel} aria-label="员工待办清单">
      <header className={derivedCss.header}>
        <div>
          <h2>员工待办清单</h2>
          <p>试用评估、劳动合同、入职任务与员工变动中需跟进的事项；入职任务按负责人匹配当前员工，其余进入岗位公共待办，超期超过 90 天单独归入历史积压。</p>
        </div>
        <div className={derivedCss.toolbar}>
          <span className={layout.pill}>有效 {validTodos.length} 项</span>
          {historyTodos.length > 0 && <span className={layout.pill} data-tone="warn">历史积压 {historyTodos.length} 项</span>}
          {canExpand && <button type="button" className={derivedCss.actionButton}
            onClick={() => { setExpanded(value => !value) }}>
            {expanded ? '收起' : `展开全部 ${activeTodos.length} 项`}
          </button>}
        </div>
      </header>
      {notice !== undefined && <p className={derivedCss.note} role="status">{notice}</p>}
      {readyCount === 0
        ? <p className={derivedCss.message}>{loading ? '正在读取员工待办…' : '员工待办读取失败，请刷新重试。'}</p>
        : model.todos.length === 0
          ? <p className={derivedCss.message}>{model.note}</p>
          : <>
            <div className={layout.subTabs} role="tablist" aria-label="员工待办分类">
              <button type="button" role="tab" aria-selected={tab === 'mine'}
                className={tab === 'mine' ? layout.subTabActive : layout.subTab}
                onClick={() => { setSelectedTab('mine') }}>我的待办 {myTodos.length}</button>
              <button type="button" role="tab" aria-selected={tab === 'public'}
                className={tab === 'public' ? layout.subTabActive : layout.subTab}
                onClick={() => { setSelectedTab('public') }}>岗位公共待办 {publicTodos.length}</button>
              {historyTodos.length > 0 && <button type="button" role="tab" aria-selected={tab === 'history'}
                className={tab === 'history' ? layout.subTabActive : layout.subTab}
                onClick={() => { setSelectedTab('history') }}>历史积压 {historyTodos.length}</button>}
            </div>
            <div className={layout.tabPanel} role="tabpanel"
              aria-label={tab === 'mine' ? '员工我的待办' : tab === 'history' ? '员工历史积压' : '员工岗位公共待办'}>
              <p className={layout.tabScope}>{scopeText}</p>
              {visible.length === 0 ? <p className={derivedCss.message}>{emptyNote}</p> : renderTable(visible)}
            </div>
            <p className={wbCss.pendingNote}>
              <span className={wbCss.tag} data-tone="warn">B · 字段待确认</span>
              入职任务按后台 schema 的 owner_user_id（负责人）字段匹配当前员工；合同、试用评估与员工变动暂无负责人/审批人字段，继续作为岗位公共待办展示。
            </p>
          </>}
    </section>
  </div>
}
