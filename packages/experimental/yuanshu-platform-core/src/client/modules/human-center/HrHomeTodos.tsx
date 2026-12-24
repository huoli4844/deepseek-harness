/** 人力首页今日待办：并行读取可见单据，按 HRBP 日常处理队列展示数量、代表条目与台账入口。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchAllHrRecords } from './hr-derived-source.ts'
import { localDateText } from './hr-derived-utils.ts'
import { hrHomeTodoGroups } from './home-todos-viewmodel.ts'
import type { HrRecordRow, HrResourceSchema, HrTabId } from './hr-resource-model.ts'
import css from './human-ops-overview.module.css'

const RESOURCES = ['offboardings', 'contracts', 'probation-reviews', 'interviews', 'offers', 'payroll-variance-tasks'] as const
type TodoLoadState = 'loading' | 'ready' | 'failure'
type TodoStatusMap = Readonly<Record<string, TodoLoadState>>

function initialStatuses(): Record<string, TodoLoadState> {
  return Object.fromEntries(RESOURCES.map(resource => [resource, 'loading' as const]))
}

/**
 * 渲染首页今日待办面板；任一资源读取失败只隐藏对应分组，不阻塞其他队列。
 * @param props - 人力 schema 映射、台账跳转回调与可选的今天日期。
 * @returns 今日待办分组面板。
 */
export function HrHomeTodos({ schemaMap, onOpen, onOpenRecord, today }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  /** 直接按单据编号打开对应台账记录；缺省时回退为打开资源台账首页。 */
  readonly onOpenRecord?: ((resource: string, keyword?: string) => void) | undefined
  readonly today?: string | undefined
}) {
  const [rows, setRows] = useState<Readonly<Record<string, readonly HrRecordRow[]>>>({})
  const [statuses, setStatuses] = useState<TodoStatusMap>(initialStatuses)
  const [attempt, setAttempt] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const todayText = today ?? localDateText()
  useEffect(() => {
    const controller = new AbortController()
    setRows({})
    setStatuses(initialStatuses())
    for (const resource of RESOURCES) {
      void fetchAllHrRecords(resource, controller.signal).then((records) => {
        if (controller.signal.aborted) return
        setRows(previous => ({ ...previous, [resource]: records }))
        setStatuses(previous => ({ ...previous, [resource]: 'ready' }))
      }).catch(() => {
        if (!controller.signal.aborted) setStatuses(previous => ({ ...previous, [resource]: 'failure' }))
      })
    }
    return () => { controller.abort() }
  }, [attempt])
  const retry = useCallback(() => { setAttempt(value => value + 1) }, [])
  const groups = useMemo(() => hrHomeTodoGroups({ rows, schemaMap, today: todayText }), [rows, schemaMap, todayText])
  const pending = RESOURCES.some(resource => (statuses[resource] ?? 'loading') === 'loading')
  const loaded = RESOURCES.filter(resource => statuses[resource] === 'ready').length
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  const previewRows = groups.flatMap(group => group.items.slice(0, 3).map(item => ({ group, item })))
  const visibleRows = expanded ? groups.flatMap(group => group.items.map(item => ({ group, item }))) : previewRows
  return <section className={css.todoPanel} aria-label="今日待办">
    <header className={css.panelHeader}>
      <div>
        <h2>今日待办</h2>
        <span>{todayText} · 按 HRBP 日常处理队列汇总当前账号可见单据</span>
      </div>
      {loaded > 0 && !pending && <span className={css.todoSummary}>
        共 {total} 项待处理
        {total > previewRows.length && <button type="button" className={css.todoExpand}
          onClick={() => { setExpanded(value => !value) }}>{expanded ? '收起' : `展开全部 ${String(total)} 项`}</button>}
      </span>}
    </header>
    {loaded === 0 && pending && <p className={css.todoMessage} role="status">正在读取今日待办…</p>}
    {loaded === 0 && !pending && <p className={css.todoMessage}>今日待办读取失败。
      <button type="button" className={css.todoAction} onClick={retry}>重试</button></p>}
    {loaded > 0 && groups.length === 0 && <p className={css.todoMessage}>今日暂无待处理事项。</p>}
    {groups.length > 0 && <div className={css.todoTableWrap}>
      <table className={css.todoTable}>
        <thead><tr><th>类型</th><th>对象</th><th>事项</th><th>操作</th></tr></thead>
        <tbody>{visibleRows.map(({ group, item }) => <tr key={`${group.id}-${item.key}`}>
          <td><span className={css.todoType} data-tone={group.tone}>{group.title}
            {group.count > 3 && <small>共 {group.count}</small>}</span></td>
          <td className={css.todoObject}>{item.title}</td>
          <td className={css.todoDetail}>{item.detail}</td>
          <td><button type="button" className={css.todoAction} disabled={onOpen === undefined && onOpenRecord === undefined}
            onClick={() => {
              if (onOpenRecord !== undefined && item.keyword !== '') onOpenRecord(group.target.resource, item.keyword)
              else onOpen?.(group.target.tab, group.target.resource)
            }}>{group.target.actionLabel}</button></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {pending && loaded > 0 && <p className={css.todoFootnote}>部分待办队列仍在读取中…</p>}
  </section>
}
