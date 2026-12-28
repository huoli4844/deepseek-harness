/** 合同到期跟踪：按劳动合同到期日展示临期与已过期合同，不推算续签结论。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  dateOnly, daysFromToday, fieldDisplay, localDateText, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['contracts'] as const
const DUE_SOON_DAYS = 60

type ContractFilter = 'all' | 'attention' | 'due' | 'expired' | 'missing'

/**
 * 展示劳动合同到期日、剩余天数与续签信息。
 * @param props - 后台人力 schema 映射、可选的今天日期与风险卡初始筛选。
 * @returns 合同到期跟踪视图。
 */
export function HrContractTracker({ schemaMap, today, initialFocus }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  /** 从风险卡进入时的初始筛选标识。 */
  readonly initialFocus?: string | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const todayText = today ?? localDateText()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ContractFilter>(() => initialFocus === 'focus:contract-due' ? 'attention' : 'all')
  const [page, setPage] = useState(1)
  const schema = schemaMap.contracts
  const model = useMemo(() => {
    const contracts = rows.contracts ?? []
    const items = contracts.map((row) => {
      const end = dateOnly(row.end_date)
      const remaining = end === undefined ? undefined : daysFromToday(end, todayText)
      const status = statusText(schema, row) ?? '状态未知'
      const rawStatus = statusRaw(schema, row)
      // 优先按状态原值判断关闭态，避免后台中文标签调整后统计失效；无 schema 时退回标签判断。
      const closed = rawStatus === undefined
        ? status === '已终止' || status === '已到期'
        : rawStatus === 'TERMINATED' || rawStatus === 'EXPIRED'
      return {
        key: scalarText(row.id) ?? '',
        employee: fieldDisplay(schema, row, 'employee_id') ?? `员工 #${scalarText(row.employee_id) ?? '—'}`,
        contractNo: fieldDisplay(schema, row, 'contract_no') ?? `#${scalarText(row.id) ?? ''}`,
        keyword: scalarText(row.contract_no) ?? '',
        type: fieldDisplay(schema, row, 'contract_type') ?? '—',
        start: dateOnly(row.start_date),
        end,
        remaining,
        renewal: fieldDisplay(schema, row, 'renewal_count') ?? '—',
        status,
        signedAt: scalarText(row.signed_at)?.slice(0, 16).replace('T', ' ') ?? '—',
        expired: remaining !== undefined && remaining < 0 && !closed,
        dueSoon: remaining !== undefined && remaining >= 0 && remaining <= DUE_SOON_DAYS && !closed,
      }
    }).sort((left, right) => (left.end ?? '9999-12-31').localeCompare(right.end ?? '9999-12-31'))
    return {
      items,
      summary: {
        total: items.length,
        dueSoon: items.filter(item => item.dueSoon).length,
        expired: items.filter(item => item.expired).length,
        missingEnd: items.filter(item => item.end === undefined).length,
      },
    }
  }, [rows, schema, todayText])
  const keyword = query.trim().toLowerCase()
  const visibleItems = useMemo(() => model.items.filter((item) => {
    if (filter === 'attention' && !item.dueSoon && !item.expired) return false
    if (filter === 'due' && !item.dueSoon) return false
    if (filter === 'expired' && !item.expired) return false
    if (filter === 'missing' && item.end !== undefined) return false
    return keyword === '' || item.employee.toLowerCase().includes(keyword)
      || item.contractNo.toLowerCase().includes(keyword)
  }), [model.items, filter, keyword])
  const range = pageWindow(visibleItems.length, page)
  const pageItems = visibleItems.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])

  return <HrDerivedFrame title="合同到期跟踪" state={state} reload={reload}
    description={`按劳动合同到期日展示未来 ${DUE_SOON_DAYS} 天内到期与已过到期日的合同；续签、终止以后台流程为准。`}>
    <div className={css.statGrid}>
      <div className={css.stat}><span>劳动合同</span><strong>{model.summary.total}</strong><small>当前账号可见范围</small></div>
      <div className={css.stat}><span>60 天内到期</span><strong>{model.summary.dueSoon}</strong><small>到期日在今天起 60 天内</small></div>
      <div className={css.stat}><span>已过到期日</span><strong>{model.summary.expired}</strong><small>到期日早于今天且合同未关闭</small></div>
      <div className={css.stat}><span>未填写到期日</span><strong>{model.summary.missingEnd}</strong><small>缺少到期日字段</small></div>
    </div>
    {model.summary.expired > 0 && <p className={css.alert}>有 {model.summary.expired} 份合同已过到期日且状态未关闭，请核实续签或终止办理。</p>}
    {model.summary.dueSoon > 0 && <p className={css.note}>有 {model.summary.dueSoon} 份合同将在 {DUE_SOON_DAYS} 天内到期，请提前安排续签沟通。</p>}
    <section className={css.panel} aria-label="劳动合同到期清单">
      <div className={css.toolbar}>
        <label>搜索<input type="search" aria-label="搜索合同" placeholder="按员工或合同编号搜索"
          value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></label>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'all'}
          onClick={() => { setFilter('all'); setPage(1) }}>全部 {model.summary.total}</button>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'attention'}
          onClick={() => { setFilter('attention'); setPage(1) }}>临期及已过期 {model.summary.dueSoon + model.summary.expired}</button>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'due'}
          onClick={() => { setFilter('due'); setPage(1) }}>60 天内到期 {model.summary.dueSoon}</button>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'expired'}
          onClick={() => { setFilter('expired'); setPage(1) }}>已过到期日 {model.summary.expired}</button>
        <button type="button" className={css.actionButton} aria-pressed={filter === 'missing'}
          onClick={() => { setFilter('missing'); setPage(1) }}>未填写到期日 {model.summary.missingEnd}</button>
        <span className={css.hint}>共 {visibleItems.length} / {model.items.length} 条</span>
        {filter === 'attention' && <span className={css.tag} data-tone="warn">当前筛选：60 天内到期或已过到期日</span>}
      </div>
      {model.items.length === 0 ? <p className={css.message}>暂无可展示的劳动合同。</p>
        : visibleItems.length === 0 ? <p className={css.hint}>没有匹配的劳动合同。</p> : <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead><tr>
                <th>员工</th><th>合同编号</th><th>合同类型</th><th>合同起始日</th><th>合同到期日</th>
                <th>剩余天数</th><th>续签次数</th><th>状态</th><th>合同签署时间</th>{openRecord !== undefined && <th>操作</th>}
              </tr></thead>
              <tbody>{pageItems.map(item => <tr key={item.key}>
                <td>{item.employee}</td><td>{item.contractNo}</td><td>{item.type}</td>
                <td>{item.start ?? '—'}</td><td>{item.end ?? '—'}</td>
                <td>{item.remaining === undefined ? '—' : item.expired
                  ? <span className={css.tag} data-tone="danger">已过期 {-item.remaining} 天</span>
                  : item.dueSoon ? <span className={css.tag} data-tone="warn">{item.remaining} 天</span> : `${item.remaining} 天`}</td>
                <td>{item.renewal}</td><td>{item.status}</td><td>{item.signedAt}</td>
                {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                  onClick={() => { openRecord('contracts', item.keyword) }}>查看单据</button></td>}
              </tr>)}</tbody>
            </table>
          </div>
          <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="合同到期分页" />
        </>}
    </section>
    <p className={css.hint}>到期日只按合同起始日、到期日与状态字段展示；不根据单条合同推算人事部门汇总的到期风险指标。</p>
  </HrDerivedFrame>
}
