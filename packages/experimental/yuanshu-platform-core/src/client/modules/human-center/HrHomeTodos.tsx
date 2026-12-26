/** 人力工作台今日待办展示：用分段标签切换“我的待办”与“岗位公共待办”，并标注超期与归属字段。 */
import { useState } from 'react'
import type { PersonalAccess } from '../../shared/personal-identity.ts'
import {
  HR_HOME_TODO_PREVIEW_ROWS, hrHomeTodoOwnershipGroups, hrHomeTodoVisibleRows,
} from './home-todos-viewmodel.ts'
import type { HrHomeTodoGroup, HrHomeTodoStatus } from './home-todos-viewmodel.ts'
import type { HrTabId } from './hr-resource-model.ts'
import css from './human-ops-overview.module.css'
import wbCss from './human-workbench.module.css'
import layout from './human-workbench-layout.module.css'

type TodoTab = 'mine' | 'public'

function sumBy(groups: readonly HrHomeTodoGroup[], pick: (group: HrHomeTodoGroup) => number): number {
  return groups.reduce((sum, group) => sum + pick(group), 0)
}

/**
 * 渲染今日待办：按当前员工身份拆分个人待办与岗位公共待办，读取失败时提供重试。
 * @param props - 待办分组、读取状态、身份状态、展开状态与台账跳转回调。
 * @returns 今日待办面板。
 */
export function HrHomeTodos({ groups, statuses, today, identity, expanded, onToggleExpand, onRetry, onOpen, onOpenRecord }: {
  readonly groups: readonly HrHomeTodoGroup[]
  readonly statuses: Readonly<Record<string, HrHomeTodoStatus>>
  readonly today: string
  readonly identity: PersonalAccess | undefined
  readonly expanded: boolean
  readonly onToggleExpand: () => void
  readonly onRetry: () => void
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenRecord?: ((resource: string, keyword?: string) => void) | undefined
}) {
  const [selected, setSelected] = useState<TodoTab>()
  const statusValues = Object.values(statuses)
  const pending = statusValues.some(status => status === 'loading')
  const loaded = statusValues.filter(status => status === 'ready').length
  const { mine: myGroups, public: publicGroups } = hrHomeTodoOwnershipGroups(groups)
  const myTotal = sumBy(myGroups, group => group.count)
  const publicTotal = sumBy(publicGroups, group => group.count)
  // 未手动切换时：已识别当前员工且存在个人待办才默认展示“我的待办”，否则先展示岗位公共待办。
  const tab: TodoTab = selected ?? (identity?.state === 'ready' && myTotal > 0 ? 'mine' : 'public')
  const total = myTotal + publicTotal
  const overdueTotal = sumBy(groups, group => group.overdueCount)
  const activeGroups = tab === 'mine' ? myGroups : publicGroups
  const activeTotal = tab === 'mine' ? myTotal : publicTotal
  const rows = hrHomeTodoVisibleRows(activeGroups, expanded)
  const identityNote = identity === undefined || identity.state === 'loading'
    ? '正在识别当前员工身份…'
    : identity.state === 'denied' ? '当前员工身份权限受限，暂不展示个人待办。'
      : identity.state === 'failure' ? '当前员工身份读取失败，暂不展示个人待办。'
        : rows.length === 0 ? '当前没有分配给你的待办事项。' : ''
  const scopeText = tab === 'mine'
    ? `按当前员工匹配：面试安排·面试官 / 入职任务·负责人 / 离职交接任务·负责人 / 工资差异处理·负责人 · 共 ${String(myTotal)} 项`
    : `非个人待办 · 含未分配负责人、由他人负责或暂无归属字段的可见单据 · 共 ${String(publicTotal)} 项`
  const emptyText = tab === 'mine'
    ? (identityNote !== '' ? identityNote : '当前没有分配给你的待办事项。')
    : '当前没有岗位公共待办事项。'
  const renderTable = () =>
    <div className={css.todoTableWrap}>
      <table className={`${css.todoTable} ${layout.actionTable}`}>
        <thead><tr><th>类型</th><th>对象</th><th>事项</th><th>操作</th></tr></thead>
        <tbody>{rows.map(({ group, item }) => <tr key={`${group.id}-${item.key}`}>
          <td><span className={css.todoType} data-tone={group.tone}>{group.title}
            {group.count > HR_HOME_TODO_PREVIEW_ROWS && <small>共 {group.count}</small>}</span></td>
          <td className={css.todoObject}>{item.title}</td>
          <td className={css.todoDetail}>{item.detail}
            {item.ownerField !== undefined && item.ownerLabel !== undefined && ` · ${item.ownerField} ${item.ownerLabel}`}
            {item.overdue && <span className={wbCss.overdueTag}>已超期</span>}</td>
          <td><button type="button" className={css.todoAction}
            disabled={onOpen === undefined && onOpenRecord === undefined}
            onClick={() => {
              if (onOpenRecord !== undefined && item.keyword !== '') onOpenRecord(group.target.resource, item.keyword)
              else onOpen?.(group.target.tab, group.target.resource)
            }}>{group.target.actionLabel}</button></td>
        </tr>)}</tbody>
      </table>
    </div>
  return <section className={wbCss.panel} aria-label="今日待办">
    <header className={wbCss.panelHeader}>
      <div>
        <h2>今日待办</h2>
        <span>{today} · 按当前员工归属字段拆分个人待办与岗位公共待办</span>
      </div>
      {loaded > 0 && !pending && <span className={layout.cardMeta}>
        <span className={layout.pill}>共 {total} 项</span>
        {overdueTotal > 0 && <span className={layout.pill} data-tone="warn">超期 {overdueTotal} 项</span>}
        {activeTotal > HR_HOME_TODO_PREVIEW_ROWS && <button type="button" className={css.todoExpand}
          onClick={onToggleExpand}>{expanded ? '收起' : `展开全部 ${String(activeTotal)} 项`}</button>}
      </span>}
    </header>
    {loaded === 0 && pending && <p className={css.todoMessage} role="status">正在读取今日待办…</p>}
    {loaded === 0 && !pending && <p className={css.todoMessage}>今日待办读取失败。
      <button type="button" className={css.todoAction} onClick={onRetry}>重试</button></p>}
    {loaded > 0 && !pending && total === 0 && <p className={css.todoMessage}>今日暂无待处理事项。</p>}
    {loaded > 0 && total > 0 && <>
      <div className={layout.subTabs} role="tablist" aria-label="今日待办分类">
        <button type="button" role="tab" aria-selected={tab === 'mine'}
          className={tab === 'mine' ? layout.subTabActive : layout.subTab}
          onClick={() => { setSelected('mine') }}>我的待办 {myTotal}</button>
        <button type="button" role="tab" aria-selected={tab === 'public'}
          className={tab === 'public' ? layout.subTabActive : layout.subTab}
          onClick={() => { setSelected('public') }}>岗位公共待办 {publicTotal}</button>
      </div>
      <div className={layout.tabPanel} role="tabpanel" aria-label={tab === 'mine' ? '我的待办' : '岗位公共待办'}>
        <p className={layout.tabScope}>{scopeText}</p>
        {rows.length === 0 ? <p className={css.todoMessage}>{emptyText}</p> : renderTable()}
      </div>
    </>}
    {loaded > 0 && !pending && <p className={wbCss.pendingNote}>
      <span className={wbCss.tag} data-tone="warn">B · 字段待确认</span>
      面试安排（面试官）、入职任务（负责人）、离职交接任务（负责人）与工资差异处理（负责人）已按后台 schema 字段匹配当前员工；离职单、合同、试用评估与录用单暂无负责人/经办人/审批人字段，继续作为岗位公共待办展示。
    </p>}
    {pending && loaded > 0 && <p className={css.todoFootnote}>部分待办队列仍在读取中…</p>}
  </section>
}
