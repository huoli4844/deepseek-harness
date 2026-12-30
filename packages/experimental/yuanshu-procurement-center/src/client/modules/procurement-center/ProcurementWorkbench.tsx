/** 个人采购工作台：按当前员工汇总订单交付、请购推进与供应商准入事项，提供快捷办理、台账衔接和写操作入口。 */
import { useCallback, useMemo, useState } from 'react'
import type { BusinessWriteAction } from '../../shared/business-write.ts'
import { accessAllows, type PersonalAccess } from '../../shared/personal-identity.ts'
import { ListPagination, pageWindow } from '../../shared/ListPagination.tsx'
import type { ProcurementDashboardData } from './dashboard-model.ts'
import type { ProcurementLedgerRoute, ProcurementT } from './model.ts'
import type { ProcurementPersonalFilter, ProcurementPersonalItem } from './procurement-personal.ts'
import { personalProcurementAssistantPrompt, personalProcurementWorkbench } from './procurement-personal.ts'
import { PROCUREMENT_WRITE_PERMISSIONS, procurementActionView, requisitionCreateAction } from './procurement-write.ts'
import css from './procurement-workspace.module.css'

const FILTERS: readonly { readonly key: ProcurementPersonalFilter; readonly label: string }[] = [
  { key: 'all', label: '全部' }, { key: 'order', label: '采购订单' },
  { key: 'requisition', label: '请购' }, { key: 'supplier', label: '供应商' },
]
const FILTER_SOURCE: Readonly<Record<Exclude<ProcurementPersonalFilter, 'all'>, string>> = {
  order: 'orders', requisition: 'requisitions', supplier: 'suppliers',
}
type PriorityFilter = 'all' | 'overdue' | 'due'
const LEDGER_ROUTE: Readonly<Record<ProcurementPersonalItem['kind'], ProcurementLedgerRoute>> = {
  order: { tab: 'orders', sub: 'orders' },
  requisition: { tab: 'sourcing', sub: 'requisitions' },
  supplier: { tab: 'suppliers', sub: 'records' },
}
const LEDGER_LABEL: Readonly<Record<ProcurementPersonalItem['kind'], string>> = {
  order: '采购订单台账', requisition: '请购单台账', supplier: '供应商档案',
}
const KIND_LABEL: Readonly<Record<ProcurementPersonalItem['kind'], string>> = {
  order: '采购订单', requisition: '请购', supplier: '供应商',
}

function identityStateText(state: 'loading' | 'denied' | 'failure'): string {
  return state === 'denied' ? '无法读取当前员工身份或权限，个人采购待办暂不可用。'
    : state === 'failure' ? '当前员工身份读取失败，请稍后重试或检查登录状态。' : '正在读取当前员工身份…'
}

function matchesQuery(item: ProcurementPersonalItem, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  return [item.title, item.status, item.summary, item.meta, item.side ?? '', item.tags.join(' '),
    ...item.fields.map(field => `${field.label} ${field.value}`)]
    .some(text => text.toLowerCase().includes(needle))
}

/** 渲染个人采购工作台：快捷办理、风险筛选、分页队列、详情与写操作入口。 */
export function ProcurementWorkbench({ data, access, t, onAskAssistant, onRequestWrite, onOpenLedger, embedded = false }: {
  readonly data: ProcurementDashboardData | undefined
  readonly access: PersonalAccess | undefined
  readonly t: ProcurementT
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRequestWrite?: (action: BusinessWriteAction) => void
  /** 打开对应业务台账并带入检索条件。 */
  readonly onOpenLedger?: ((route: ProcurementLedgerRoute) => void) | undefined
  /** 运营总览页嵌入时不再占满整页高度，由外层滚动承载。 */
  readonly embedded?: boolean | undefined
}) {
  const queue = useMemo(() => personalProcurementWorkbench(data, access, t), [data, access, t])
  const createAction = useMemo(() => requisitionCreateAction(), [])
  const [filter, setFilter] = useState<ProcurementPersonalFilter>('all')
  const [priority, setPriority] = useState<PriorityFilter>('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const [query, setQuery] = useState('')
  const noticeStates = useMemo(() => new Map(queue.notices.map(notice => [notice.key, notice.state])), [queue.notices])
  const changePage = useCallback((next: number) => { setPage(next); setSelectedId(''); setQuestion('') }, [])
  const canCreate = accessAllows(access, PROCUREMENT_WRITE_PERMISSIONS.requisitionCreate)
  if (queue.state !== 'ready') {
    return <section className={css.personalState} role={queue.state === 'failure' || queue.state === 'denied' ? 'alert' : 'status'}>
      <h2>我的采购工作台</h2>
      <p>{identityStateText(queue.state)}</p>
      <p className={css.detailNote}>个人采购待办只显示分配给当前员工的事项，不读取或展示其他员工的待办。</p>
    </section>
  }
  const filteredGroups = queue.groups.map(group => ({
    ...group,
    items: group.items.filter(item => (filter === 'all' || item.filter === filter)
      && (priority === 'all' || item.group === priority) && matchesQuery(item, query)),
  })).filter(group => group.items.length > 0)
  const flat = filteredGroups.flatMap(group => group.items.map(item => ({ group, item })))
  const range = pageWindow(flat.length, page)
  const pageEntries = flat.slice(range.start, range.end)
  const pageGroups: { key: string; label: string; total: number; items: ProcurementPersonalItem[] }[] = []
  for (const entry of pageEntries) {
    const last = pageGroups.at(-1)
    if (last?.key === entry.group.key) last.items.push(entry.item)
    else pageGroups.push({ key: entry.group.key, label: entry.group.label, total: entry.group.items.length, items: [entry.item] })
  }
  const selected = pageEntries.find(entry => entry.item.id === selectedId)?.item ?? pageEntries[0]?.item
  const actions = selected === undefined ? undefined : procurementActionView(selected.source, selected.kind, access, data?.dictionaries)
  const changeFilter = (next: ProcurementPersonalFilter): void => {
    setFilter(next); setPage(1); setSelectedId(''); setQuestion('')
  }
  const changeQuery = (next: string): void => {
    setQuery(next); setPage(1); setSelectedId(''); setQuestion('')
  }
  const selectPriority = (next: Exclude<PriorityFilter, 'all'>): void => {
    setPriority(current => current === next ? 'all' : next)
    setPage(1); setSelectedId(''); setQuestion('')
  }
  const ask = (prompt: string): void => {
    if (selected === undefined || onAskAssistant === undefined) return
    onAskAssistant(personalProcurementAssistantPrompt(selected, prompt))
  }
  const countLabel = (key: ProcurementPersonalFilter): string => {
    if (key === 'all') return String(queue.items.length)
    return noticeStates.has(FILTER_SOURCE[key]) ? '—' : String(queue.counts[key])
  }
  const showRisk = queue.notices.length === 0 && (queue.riskCounts.overdue > 0 || queue.riskCounts.due > 0)
  return <div className={`${css.personalWorkbench}${embedded ? ` ${css.personalWorkbenchEmbedded}` : ''}`}>
    <section className={css.quickActions} aria-label="快捷办理">
      <header className={css.quickActionsHead}>
        <strong>快捷办理</strong>
        <span>采购日常操作与常用台账入口；写操作提交前需二次确认。</span>
      </header>
      <div className={css.quickActionsGrid}>
        <button type="button" className={css.quickAction} data-primary="true"
          disabled={!canCreate || onRequestWrite === undefined}
          title={onRequestWrite === undefined ? '当前环境未提供写操作入口。'
            : !canCreate ? '当前账号未授予请购新建操作权限。' : undefined}
          onClick={() => { if (onRequestWrite !== undefined && canCreate) onRequestWrite(createAction) }}>
          <strong>新建请购</strong><small>登记请购用途、紧急程度与需求日期</small>
        </button>
        <button type="button" className={css.quickAction} disabled={onOpenLedger === undefined}
          onClick={() => { onOpenLedger?.({ tab: 'sourcing', sub: 'requisitions' }) }}>
          <strong>请购单台账</strong><small>核对全部请购的审批与推进状态</small>
        </button>
        <button type="button" className={css.quickAction} disabled={onOpenLedger === undefined}
          onClick={() => { onOpenLedger?.({ tab: 'orders', sub: 'orders' }) }}>
          <strong>采购订单台账</strong><small>查看订单交付、金额与跟进记录</small>
        </button>
        <button type="button" className={css.quickAction} disabled={onOpenLedger === undefined}
          onClick={() => { onOpenLedger?.({ tab: 'suppliers', sub: 'records', status: 'pending', statusLabel: '待准入' }) }}>
          <strong>待准入供应商</strong><small>查看准入状态为待准入的供应商</small>
        </button>
      </div>
    </section>
    <div className={css.personalKpis} aria-label="我的采购待办概览">
      {queue.kpis.map(kpi => <button type="button" key={kpi.key} className={css.personalKpi} data-tone={kpi.tone}
        aria-pressed={filter === kpi.key} onClick={() => { changeFilter(kpi.key) }}>
        <span>{kpi.label}</span><strong>{kpi.value}</strong><small>{kpi.detail}</small>
      </button>)}
    </div>
    {queue.notices.length > 0 && <div className={css.personalNotices} role="status">
      {queue.notices.map(notice => <span key={notice.key}>{notice.label}：{notice.state === 'denied' ? '权限受限' : notice.state === 'failure' ? '读取失败' : '正在读取'}</span>)}
    </div>}
    <p className={css.riskNote}>{queue.queueNote}</p>
    {queue.publicItems.length > 0 && <section className={css.publicQueue} aria-label="公共队列 · 已批准待转订单请购">
      <header className={css.publicQueueHead}>
        <h2>公共队列 · 已批准待转订单请购</h2>
        <span>{queue.publicItems.length} 项 · 不计入个人待办</span>
      </header>
      <div className={css.publicQueueList}>
        {queue.publicItems.map(item => <article key={item.id} className={css.publicQueueItem}>
          <div className={css.rowTitle}>{item.title}
            <span className={css.rowTag} data-tone={item.statusTone}>{item.status}</span>
            {item.tags.map(tag => <span key={tag} className={css.rowTag} data-tone="accent">{tag}</span>)}
          </div>
          <div className={css.rowSummary}>{item.summary}</div>
          <div className={css.rowMeta}>{item.meta}</div>
          {onOpenLedger !== undefined && <div className={css.publicQueueActions}>
            <button type="button" className={css.ledgerLink}
              onClick={() => { onOpenLedger({ tab: 'sourcing', sub: 'requisitions', query: item.title }) }}>
              在请购台账中查看
            </button>
          </div>}
        </article>)}
      </div>
    </section>}
    <div className={css.workbench}>
      <section className={css.listPanel} aria-label="我的采购待办队列">
        <header className={css.listHeader}><div><h2>我的采购待办</h2><span>共 {queue.items.length} 项{flat.length !== queue.items.length ? ` · 当前 ${flat.length} 项` : ''}</span></div></header>
        <div className={css.personalFilterBoard}>
          {showRisk && (
            <div className={css.personalFilterRow}>
              <span className={css.personalFilterLabel}>事项状态</span>
              <div className={css.personalFilterOptions} role="group" aria-label="风险事项筛选">
                {queue.riskCounts.overdue > 0 && <button type="button" className={css.personalFilter} data-tone="danger"
                  aria-pressed={priority === 'overdue'} onClick={() => { selectPriority('overdue') }}>
                  已逾期 {queue.riskCounts.overdue} 项
                </button>}
                {queue.riskCounts.due > 0 && <button type="button" className={css.personalFilter} data-tone="warn"
                  aria-pressed={priority === 'due'} onClick={() => { selectPriority('due') }}>
                  七日内到期 {queue.riskCounts.due} 项
                </button>}
                {priority !== 'all' && <span className={css.riskActive}>
                  已按{priority === 'overdue' ? '已逾期' : '七日内到期'}筛选，再次点击取消</span>}
              </div>
            </div>
          )}
          <div className={css.personalFilterRow}>
            <span className={css.personalFilterLabel}>事项类型</span>
            <div className={css.personalFilterOptions} role="group" aria-label="个人采购待办筛选">
              {FILTERS.map(item => <button type="button" key={item.key} className={css.personalFilter}
                aria-pressed={filter === item.key} onClick={() => { changeFilter(item.key) }}>
                {item.label} ({countLabel(item.key)})
              </button>)}
            </div>
          </div>
        </div>
        <div className={css.workbenchTools}>
          <label className={css.workbenchSearch}>
            <span>搜索</span>
            <input type="search" className={css.workbenchSearchInput} aria-label="搜索我的采购待办"
              placeholder="按标题、编号、状态或负责人搜索" value={query}
              onChange={(event) => { changeQuery(event.target.value) }} />
          </label>
        </div>
        {flat.length === 0 ? <p className={css.listState}>{queue.items.length === 0 ? '当前没有分配给你的采购待办事项。'
          : '当前筛选下没有待处理事项，可清空搜索或取消风险筛选后查看。'}</p>
          : <>
            <div className={css.personalTableHead} aria-hidden="true">
              <span>事项名称</span><span>事项类型</span><span>截止 / 提示</span><span>事项说明</span><span>操作</span>
            </div>
            <div className={css.listRows}>
              {pageGroups.map(group => <section key={group.key} className={css.personalGroup}>
                <h3 className={css.personalGroupTitle} data-danger={group.key === 'overdue' ? 'true' : undefined}>{group.label} · {group.total}</h3>
                {group.items.map(item => <button type="button" key={item.id} className={css.listRow}
                  aria-current={selected?.id === item.id ? 'true' : undefined} onClick={() => { setSelectedId(item.id); setQuestion('') }}>
                  <span className={css.tableNameCell}>
                    <span className={css.rowTitle}>{item.title}</span>
                    <span className={css.tableInlineMeta}>
                      <span className={css.rowTag} data-tone={item.statusTone}>{item.status}</span>
                      {item.tags.map(tag => <span key={tag} className={css.rowTag} data-tone="accent">{tag}</span>)}
                    </span>
                  </span>
                  <span className={css.tableTypeCell}>{KIND_LABEL[item.kind]}</span>
                  <span className={css.tableSideCell}>{item.side ?? '— — —'}</span>
                  <span className={css.tableDescCell}>
                    <span className={css.rowSummary}>{item.summary}</span>
                    <span className={css.rowMeta}>{item.meta}</span>
                  </span>
                  <span className={css.tableActionCell}>查看</span>
                </button>)}
              </section>)}
            </div>
          </>}
        {flat.length > 0 && <ListPagination page={range.page} pageCount={range.pageCount}
          onPage={changePage} ariaLabel="个人采购待办分页" />}
      </section>
      <aside className={css.detailPanel} aria-label="我的采购待办详情">
        {selected === undefined ? <p className={css.listState}>选择左侧我的采购待办查看字段与操作。</p> : <>
          <header className={css.detailHeader}>
            <div className={css.detailTitleRow}>
              <h2>{selected.title}</h2>
              <span className={css.rowTag} data-tone={selected.statusTone}>{selected.status}</span>
              {selected.tags.map(tag => <span key={tag} className={css.rowTag} data-tone="accent">{tag}</span>)}
            </div>
            <p className={css.detailMeta}>{selected.meta}</p>
          </header>
          <div className={css.detailBody}>
            {onOpenLedger !== undefined && <div className={css.detailLinks}>
              <button type="button" className={css.ledgerLink}
                onClick={() => { onOpenLedger({ ...LEDGER_ROUTE[selected.kind], query: selected.title }) }}>
                在{LEDGER_LABEL[selected.kind]}中查看
              </button>
            </div>}
            <dl className={css.fields}>{selected.fields.map(field =>
              <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
            {onRequestWrite !== undefined && actions !== undefined && (actions.actions.length > 0 || actions.hint !== undefined) &&
              <section className={css.writeActions} aria-label="可执行操作">
                {actions.actions.map(entry => <button type="button" key={entry.label} className={css.actionButton} data-primary="true"
                  onClick={() => { onRequestWrite(entry.action) }}>{entry.label}</button>)}
                {actions.hint !== undefined && <p className={css.actionHint}>{actions.hint}</p>}
              </section>}
            <section className={css.detailMore} aria-label="更多信息与帮助">
              <p className={css.detailMoreTitle}>更多信息与帮助</p>
              <div className={css.detailMoreBody}>
                <p className={css.detailNote}>写操作需二次确认，提交成功后自动重新读取数据；审批、比价选定与合同签署请回到对应业务流程。</p>
                <section className={css.assistant} aria-label="采购助手">
                  <header className={css.assistantHead}><strong>采购助手 · 已带入当前待办</strong><span>我的采购待办</span></header>
                  <div className={css.assistantPrompts}>
                    {selected.assistantPrompts.map(prompt => <button type="button" key={prompt} className={css.assistantPrompt}
                      disabled={onAskAssistant === undefined} onClick={() => { ask(prompt) }}>{prompt}</button>)}
                  </div>
                  <form className={css.assistantForm} onSubmit={(event) => {
                    event.preventDefault()
                    const value = question.trim()
                    if (value === '' || onAskAssistant === undefined) return
                    ask(value); setQuestion('')
                  }}>
                    <input className={css.assistantInput} aria-label="采购助手提问" placeholder="向采购助手提问，或描述要核对的材料…"
                      value={question} disabled={onAskAssistant === undefined} onChange={(event) => { setQuestion(event.target.value) }} />
                    <button type="submit" className={css.assistantSend}
                      disabled={onAskAssistant === undefined || question.trim() === ''}>发送</button>
                  </form>
                  {onAskAssistant === undefined && <p className={css.assistantDisabled}>当前环境未连接采购助手，可先查看字段。</p>}
                </section>
              </div>
            </section>
          </div>
        </>}
      </aside>
    </div>
  </div>
}
