/** 人力工作台待处理事项展示：有效/历史积压拆分、归属与时限筛选、认领、状态流转与员工 360 入口。 */
import { useCallback, useMemo, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrTodoArchiveEntry, HrTodoArchiveResult } from './home-todos-archive.ts'
import {
  HR_HOME_TODO_PREVIEW_ROWS, hrHomeTodoActiveGroups, hrHomeTodoFilteredRows, hrHomeTodoHistoryGroups,
  hrHomeTodoOwnershipGroups, hrHomeTodoUrgencyCounts,
} from './home-todos-filter.ts'
import type { HrHomeTodoGroup, HrHomeTodoItem, HrHomeTodoStatus } from './home-todos-viewmodel.ts'
import type { HrHomeTodoTimeFilter } from './home-todos-urgency.ts'
import { HR_OWNERSHIP_FIELDS } from './hr-ownership.ts'
import type { HrTabId } from './hr-resource-model.ts'
import { HrHomeTodoHistory } from './HrHomeTodoHistory.tsx'
import css from './human-ops-overview.module.css'
import wbCss from './human-workbench.module.css'
import layout from './human-workbench-layout.module.css'
import formCss from './hr-record-form.module.css'

type TodoTab = 'mine' | 'public' | 'history'

interface TodoActionTarget {
  readonly group: HrHomeTodoGroup
  readonly item: HrHomeTodoItem
  readonly value: string
  readonly label: string
}

function sumBy(groups: readonly HrHomeTodoGroup[], pick: (group: HrHomeTodoGroup) => number): number {
  return groups.reduce((sum, group) => sum + pick(group), 0)
}

/**
 * 渲染待处理事项：有效待办按当前员工归属拆分，历史积压独立展示并支持批量归档。
 * @param props - 待办分组、读取状态、身份状态、展开状态、跳转、认领、流转与批量归档回调。
 * @returns 待处理事项面板。
 */
export function HrHomeTodos({ groups, statuses, schemaPending = false, today, identity, expanded, onToggleExpand, onRetry,
  onOpen, onOpenRecord, onStatusAction, onClaim, onBatchArchive, onOpenEmployee }: {
  readonly groups: readonly HrHomeTodoGroup[]
  readonly statuses: Readonly<Record<string, HrHomeTodoStatus>>
  /** 单据字段契约仍在读取时为 true；避免在字段未齐时展示误判的待办数量。 */
  readonly schemaPending?: boolean | undefined
  readonly today: string
  readonly identity: PersonalAccess | undefined
  readonly expanded: boolean
  readonly onToggleExpand: () => void
  readonly onRetry: () => void
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenRecord?: ((resource: string, keyword?: string, recordId?: number | string) => void) | undefined
  /** 提交后台状态流转；成功后由调用方刷新待办数据。 */
  readonly onStatusAction?: ((resource: string, recordId: string, field: string, value: string) => Promise<void>) | undefined
  /** 有归属字段的公共待办认领为当前员工负责。 */
  readonly onClaim?: ((resource: string, recordId: string, field: string, userId: number) => Promise<void>) | undefined
  /** 批量归档历史积压；成功后由调用方刷新待办数据。 */
  readonly onBatchArchive?: ((entries: readonly HrTodoArchiveEntry[]) => Promise<HrTodoArchiveResult>) | undefined
  /** 打开关联员工的员工 360 视图。 */
  readonly onOpenEmployee?: ((employeeKey: string) => void) | undefined
}) {
  const [selected, setSelected] = useState<TodoTab>()
  const [timeFilter, setTimeFilter] = useState<HrHomeTodoTimeFilter>('all')
  const [actionTarget, setActionTarget] = useState<TodoActionTarget>()
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const [archiveNotice, setArchiveNotice] = useState('')
  const [claimBusyKey, setClaimBusyKey] = useState<string>()
  const [claimError, setClaimError] = useState('')
  const statusValues = Object.values(statuses)
  const pending = statusValues.some(status => status === 'loading') || schemaPending
  const loaded = schemaPending ? 0 : statusValues.filter(status => status === 'ready').length
  const failed = statusValues.filter(status => status === 'failure').length
  const activeAllGroups = useMemo(() => hrHomeTodoActiveGroups(groups), [groups])
  const historyGroups = useMemo(() => hrHomeTodoHistoryGroups(groups), [groups])
  const { mine: myGroups, public: publicGroups } = useMemo(
    () => hrHomeTodoOwnershipGroups(activeAllGroups), [activeAllGroups],
  )
  const myTotal = sumBy(myGroups, group => group.count)
  const publicTotal = sumBy(publicGroups, group => group.count)
  const activeTotal = myTotal + publicTotal
  const historyTotal = sumBy(historyGroups, group => group.count)
  const overdueTotal = sumBy(activeAllGroups, group => group.overdueCount)
  const currentUserId = identity?.state === 'ready' ? identity.userId : undefined
  // 默认优先展示真正需要当前 HRBP 处理的“我的待办”，其次有效公共待办，最后才落到历史积压。
  const defaultTab: TodoTab = identity?.state === 'ready' && myTotal > 0 ? 'mine'
    : publicTotal > 0 ? 'public' : historyTotal > 0 ? 'history' : 'public'
  const tab: TodoTab = selected ?? defaultTab
  const activeGroups = tab === 'mine' ? myGroups : publicGroups
  const urgencyCounts = useMemo(() => hrHomeTodoUrgencyCounts(activeGroups), [activeGroups])
  const rows = useMemo(
    () => hrHomeTodoFilteredRows(activeGroups, timeFilter, expanded),
    [activeGroups, timeFilter, expanded],
  )
  const filteredTotal = urgencyCounts.find(item => item.urgency === timeFilter)?.count ?? 0
  const visibleFilters = urgencyCounts.filter(item => item.urgency === 'all' || item.count > 0)
  const mineEmptyGuide = publicTotal > 0
    ? '当前账号未匹配到负责人字段，暂无可归入“我的待办”的单据。可在“岗位公共待办”查看并认领带归属字段的单据（面试安排、入职任务、离职交接任务、工资差异处理）；离职单、劳动合同、试用评估、录用单与员工变动暂无负责人字段，暂不支持认领。'
    : '当前账号未匹配到负责人字段，没有需要你负责的有效待办。离职单、劳动合同、试用评估、录用单与员工变动暂无负责人字段，暂不支持认领。'
  const identityNote = identity === undefined || identity.state === 'loading'
    ? '正在识别当前员工身份…'
    : identity.state === 'denied' ? '当前员工身份权限受限，暂不展示个人待办。'
      : identity.state === 'failure' ? '当前员工身份读取失败，暂不展示个人待办。'
        : rows.length === 0 ? mineEmptyGuide : ''
  const scopeText = tab === 'mine'
    ? `有效待办 · 按当前员工匹配：面试安排·面试官 / 入职任务·负责人 / 离职交接任务·负责人 / 工资差异处理·负责人 · 共 ${String(myTotal)} 项`
    : `有效公共待办 · 未关闭且超期不超过 90 天，含未分配负责人或由他人负责的单据 · 共 ${String(publicTotal)} 项`
  const emptyText = timeFilter !== 'all'
    ? '当前时限筛选下没有有效待办事项。'
    : tab === 'mine'
      ? (identityNote !== '' ? identityNote : mineEmptyGuide)
      : `当前没有岗位公共有效待办事项。${historyTotal > 0 ? `另有 ${String(historyTotal)} 项历史积压，请切换到“历史积压”核对归档。` : ''}`
  const closeAction = useCallback((): void => {
    if (actionBusy) return
    setActionTarget(undefined)
    setActionError('')
  }, [actionBusy])
  const confirmAction = useCallback(async (): Promise<void> => {
    if (actionTarget === undefined || actionBusy || onStatusAction === undefined) return
    const { group, item, value, label } = actionTarget
    if (item.recordId === undefined || item.statusField === undefined) return
    setActionBusy(true)
    setActionError('')
    try {
      await onStatusAction(group.target.resource, item.recordId, item.statusField, value)
      setActionTarget(undefined)
      setActionNotice(`已将「${item.title}」流转为「${label}」，待办已刷新。`)
    } catch (error) {
      setActionError(error instanceof Error && error.message.trim() !== ''
        ? error.message : '状态流转失败，请稍后重试。')
    } finally {
      setActionBusy(false)
    }
  }, [actionTarget, actionBusy, onStatusAction])
  const submitAction = useCallback((): void => { void confirmAction() }, [confirmAction])
  const runClaim = useCallback(async (group: HrHomeTodoGroup, item: HrHomeTodoItem): Promise<void> => {
    const definition = HR_OWNERSHIP_FIELDS[group.target.resource]
    if (onClaim === undefined || currentUserId === undefined || definition === undefined || item.recordId === undefined) return
    const key = `${group.id}-${item.key}`
    setClaimBusyKey(key)
    setClaimError('')
    setActionNotice('')
    try {
      await onClaim(group.target.resource, item.recordId, definition.field, currentUserId)
      setActionNotice(`已认领「${item.title}」，待办已刷新并归入我的待办。`)
    } catch (error) {
      setClaimError(error instanceof Error && error.message.trim() !== ''
        ? error.message : '认领失败，请稍后重试。')
    } finally {
      setClaimBusyKey(undefined)
    }
  }, [currentUserId, onClaim])
  const renderTable = () =>
    <div className={css.todoTableWrap}>
      <table className={`${css.todoTable} ${layout.actionTable}`}>
        <thead><tr><th>类型</th><th>对象</th><th>事项</th><th>操作</th></tr></thead>
        <tbody>{rows.map(({ group, item }, index) => {
          const rowKey = `${group.id}-${item.key}`
          const canClaim = onClaim !== undefined && currentUserId !== undefined
            && HR_OWNERSHIP_FIELDS[group.target.resource] !== undefined && item.recordId !== undefined
            && item.ownership === 'public' && item.ownerLabel === undefined
          return <tr key={rowKey}>
            <td><span className={css.todoType} data-tone={group.tone}>{group.title}
              {index === 0 || rows[index - 1]?.group.id !== group.id
                ? (group.count > HR_HOME_TODO_PREVIEW_ROWS && <small>共 {group.count}</small>) : null}</span></td>
            <td className={css.todoObject}>
              {onOpenEmployee !== undefined && item.employeeKey !== undefined
                ? <button type="button" className={wbCss.employeeLink}
                  onClick={() => { onOpenEmployee(item.employeeKey ?? '') }}>{item.title}</button>
                : item.title}
            </td>
            <td className={css.todoDetail}>{item.detail}
              {item.ownerField !== undefined && item.ownerLabel !== undefined && ` · ${item.ownerField} ${item.ownerLabel}`}
              {item.overdue && <span className={wbCss.overdueTag}>已超期</span>}</td>
            <td><div className={wbCss.todoActions}>
              <button type="button" className={css.todoAction}
                disabled={onOpen === undefined && onOpenRecord === undefined}
                onClick={() => {
                  if (onOpenRecord !== undefined && item.keyword !== '') {
                    onOpenRecord(group.target.resource, item.keyword, item.recordId)
                  }
                  else onOpen?.(group.target.tab, group.target.resource)
                }}>{group.target.actionLabel}</button>
              {canClaim && <button type="button" className={wbCss.todoPrimaryAction}
                disabled={claimBusyKey !== undefined}
                onClick={() => { void runClaim(group, item) }}>
                {claimBusyKey === rowKey ? '认领中…' : '认领'}
              </button>}
              {onStatusAction !== undefined && item.recordId !== undefined && item.statusField !== undefined
                && item.statusActions?.map(action => <button type="button" key={action.value}
                  className={wbCss.todoPrimaryAction} disabled={actionBusy}
                  onClick={() => {
                    setActionNotice('')
                    setActionError('')
                    setActionTarget({ group, item, value: action.value, label: action.label })
                  }}>{`流转为${action.label}`}</button>)}
            </div></td>
          </tr>
        })}</tbody>
      </table>
    </div>
  return <section className={wbCss.panel} aria-label="待处理事项">
    <header className={wbCss.panelHeader}>
      <div>
        <h2>待处理事项</h2>
        <span>{today} · 有效待办优先；超期超过 90 天的记录归入历史积压</span>
      </div>
      {loaded > 0 && !pending && <span className={layout.cardMeta}>
        <span className={layout.pill}>有效 {activeTotal} 项</span>
        {overdueTotal > 0 && <span className={layout.pill} data-tone="warn">超期 {overdueTotal} 项</span>}
        {historyTotal > 0 && <span className={layout.pill} data-tone="warn">历史积压 {historyTotal} 项</span>}
        {tab !== 'history' && filteredTotal > HR_HOME_TODO_PREVIEW_ROWS && <button type="button" className={css.todoExpand}
          onClick={onToggleExpand}>{expanded ? '收起' : `展开全部 ${String(filteredTotal)} 项`}</button>}
      </span>}
    </header>
    {archiveNotice !== '' && <p className={wbCss.todoNotice} role="status">{archiveNotice}</p>}
    {loaded === 0 && pending && <p className={css.todoMessage} role="status">正在读取待处理事项…</p>}
    {loaded === 0 && !pending && <p className={css.todoMessage}>待处理事项读取失败。
      <button type="button" className={css.todoAction} onClick={onRetry}>重试</button></p>}
    {loaded > 0 && !pending && activeTotal === 0 && historyTotal === 0
      && <p className={css.todoMessage}>当前暂无待处理事项。</p>}
    {loaded > 0 && !pending && failed > 0 && <p className={css.todoMessage} role="alert">
      有 {failed} 个待办队列读取失败，当前列表仅包含已成功读取的数据。
      <button type="button" className={css.todoAction} onClick={onRetry}>重新读取</button>
    </p>}
    {loaded > 0 && activeTotal + historyTotal > 0 && <>
      <div className={layout.subTabs} role="tablist" aria-label="待处理事项分类">
        <button type="button" role="tab" aria-selected={tab === 'mine'}
          className={tab === 'mine' ? layout.subTabActive : layout.subTab}
          onClick={() => { setArchiveNotice(''); setSelected('mine'); setTimeFilter('all') }}>我的待办 {myTotal}</button>
        <button type="button" role="tab" aria-selected={tab === 'public'}
          className={tab === 'public' ? layout.subTabActive : layout.subTab}
          onClick={() => { setArchiveNotice(''); setSelected('public'); setTimeFilter('all') }}>岗位公共待办 {publicTotal}</button>
        {historyTotal > 0 && <button type="button" role="tab" aria-selected={tab === 'history'}
          className={tab === 'history' ? layout.subTabActive : layout.subTab}
          onClick={() => { setArchiveNotice(''); setSelected('history'); setTimeFilter('all') }}>历史积压 {historyTotal}</button>}
      </div>
      {tab === 'history' ? <HrHomeTodoHistory groups={historyGroups} expanded={expanded}
        onToggleExpand={onToggleExpand} onOpen={onOpen} onOpenRecord={onOpenRecord}
        onBatchArchive={onBatchArchive} onNotice={setArchiveNotice} /> : <div className={layout.tabPanel} role="tabpanel"
        aria-label={tab === 'mine' ? '我的待办' : '岗位公共待办'}>
        <p className={layout.tabScope}>{scopeText}</p>
        <div className={wbCss.todoFilterBoard}>
          <span className={wbCss.todoFilterLabel}>事项状态</span>
          <div className={wbCss.todoTimeFilters} role="group" aria-label="待办时限筛选">
            {visibleFilters.map(item => <button type="button" key={item.urgency} className={wbCss.timeFilter}
              aria-pressed={timeFilter === item.urgency}
              onClick={() => { setTimeFilter(item.urgency) }}>{`${item.label} ${String(item.count)}`}</button>)}
          </div>
        </div>
        {actionNotice !== '' && <p className={wbCss.todoNotice} role="status">{actionNotice}</p>}
        {claimError !== '' && <p className={wbCss.todoNotice} role="alert">{claimError}</p>}
        {rows.length === 0 ? <p className={css.todoMessage}>{emptyText}</p> : renderTable()}
      </div>}
    </>}
    {loaded > 0 && !pending && <details className={wbCss.fieldNote}>
      <summary><span className={wbCss.tag}>归属说明</span>待办归属规则</summary>
      <p>
        面试安排（面试官）、入职任务（负责人）、离职交接任务（负责人）与工资差异处理（负责人）已按负责人匹配当前员工，未分配负责人的公共待办可直接认领；离职单、合同、试用评估与录用单暂未提供负责人字段，当前作为岗位公共待办展示。
      </p>
    </details>}
    {pending && loaded > 0 && <p className={css.todoFootnote}>部分待办队列仍在读取中…</p>}
    {actionTarget !== undefined && <WorkbenchModal open title="流转待办状态" closeLabel="关闭"
      onClose={closeAction} maxWidth={420}>
      <div className={formCss.confirm}>
        <p>{`确认将「${actionTarget.item.title}」的对应单据状态流转为「${actionTarget.label}」吗？提交后以服务端校验为准。`}</p>
        {actionError !== '' && <p role="alert" className={formCss.error}>{actionError}</p>}
        <div className={formCss.confirmActions}>
          <Button type="button" size="sm" variant="outline" disabled={actionBusy} onClick={closeAction}>取消</Button>
          <Button type="button" size="sm" variant="primary" disabled={actionBusy}
            onClick={submitAction}>{actionBusy ? '正在提交…' : '确认流转'}</Button>
        </div>
      </div>
    </WorkbenchModal>}
  </section>
}
