/** 财务工作台容器：维护待办筛选、快捷办理、选中工作项与对象级助手输入，组合队列和详情。 */
import { useCallback, useMemo, useState } from 'react'
import { FinanceDetailPanel } from './FinanceDetailPanel.tsx'
import type { FinanceDetailAction } from './FinanceDetailPanel.tsx'
import { FinanceEmptyState } from './FinanceEmptyState.tsx'
import { FinancePagination } from './FinancePagination.tsx'
import { FinanceQuickActions } from './FinanceQuickActions.tsx'
import type { FinanceQuickFilter } from './finance-quick-model.ts'
import { financeQuickActions } from './finance-quick-viewmodel.ts'
import type { FinanceProjectFilter } from './finance-projects-model.ts'
import type { FinanceQueue, FinanceQueueFilter, FinanceQueueKpi, FinanceTabId, FinanceWorkItem } from './finance-queue-model.ts'
import { financeAssistantPrompt, financeQueueStateLabel } from './finance-queue-viewmodel.ts'
import { financePaymentActionView } from './finance-write.ts'
import type { FinanceDetailId } from './model.ts'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './finance-center.module.css'

const FILTERS: readonly { readonly key: FinanceQueueFilter; readonly label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'payments', label: '付款申请' },
  { key: 'invoices', label: '发票' },
  { key: 'projects', label: '项目预算' },
  { key: 'payroll', label: '工资批次' },
]
const FILTER_LABEL: Readonly<Record<FinanceQueueFilter, string>> = {
  all: '全部', payments: '付款申请', invoices: '发票', projects: '项目预算', payroll: '工资批次',
}

const FOCUS_LABELS: Readonly<Record<FinanceWorkItem['kind'], string>> = {
  'payment-pending': '待审批付款申请',
  'payment-approved': '已审批待付款',
  'invoice-unpaid': '未付款发票',
  'project-over': '成本超预算项目',
  'project-incomplete': '预算或成本缺失项目',
  'payroll-pending': '工资待复核',
}

function matchesQuery(item: FinanceWorkItem, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  return [item.title, item.status, item.summary, item.meta, item.amount ?? '', item.amountLabel ?? '',
    item.tags.join(' '), ...item.fields.map(field => `${field.label} ${field.value}`)]
    .some(text => text.toLowerCase().includes(needle))
}

/** 展示快捷办理、岗位概览、待办队列、选中项详情与对象级助手入口。 */
export function FinanceWorkbench({ queue, loading, initialFilter = 'all', initialFocus = 'all',
  onDetails, onOpenTab, onOpenBudget, onAskAssistant, access, onRequestWrite }: {
  readonly queue: FinanceQueue
  readonly loading: boolean
  readonly initialFilter?: FinanceQueueFilter | undefined
  readonly initialFocus?: FinanceWorkItem['kind'] | 'all' | undefined
  readonly onDetails?: ((detailId: FinanceDetailId) => void) | undefined
  readonly onOpenTab?: ((tab: FinanceTabId) => void) | undefined
  readonly onOpenBudget?: ((filter: FinanceProjectFilter) => void) | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly access?: PersonalAccess | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
}) {
  const [filter, setFilter] = useState<FinanceQueueFilter>(initialFilter)
  const [focus, setFocus] = useState<FinanceWorkItem['kind'] | 'all'>(initialFocus)
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const [query, setQuery] = useState('')
  const [priorityOnly, setPriorityOnly] = useState(false)
  const quick = useMemo(() => financeQuickActions({ queue, access }), [queue, access])
  const groups = useMemo(() => queue.groups.map(group => ({
    ...group,
    items: group.items.filter(item => (filter === 'all' || item.filter === filter)
      && (focus === 'all' || item.kind === focus)
      && (!priorityOnly || item.group !== 'follow-up') && matchesQuery(item, query)),
  })).filter(group => group.items.length > 0), [queue.groups, filter, focus, priorityOnly, query])
  const flat = useMemo(() => groups.flatMap(group => group.items.map(item => ({ group, item }))), [groups])
  const range = pageWindow(flat.length, page)
  const pageEntries = flat.slice(range.start, range.end)
  const pageGroups: { key: string; label: string; total: number; items: FinanceWorkItem[] }[] = []
  for (const entry of pageEntries) {
    const last = pageGroups.at(-1)
    if (last?.key === entry.group.key) last.items.push(entry.item)
    else pageGroups.push({ key: entry.group.key, label: entry.group.label, total: entry.group.items.length, items: [entry.item] })
  }
  const selected = pageEntries.find(entry => entry.item.id === selectedId)?.item ?? pageEntries[0]?.item
  const paymentAction = selected?.payment === undefined ? undefined : financePaymentActionView(selected.payment, access)
  const writeAction = onRequestWrite === undefined ? undefined : paymentAction?.action
  const hasFilter = filter !== 'all' || focus !== 'all' || priorityOnly || query.trim() !== ''
  const resetPage = useCallback((): void => {
    setPage(1)
    setSelectedId('')
    setQuestion('')
  }, [])
  const changeFilter = (next: FinanceQueueFilter): void => {
    setFilter(next)
    setFocus('all')
    resetPage()
  }
  const applyKpi = (kpi: FinanceQueueKpi): void => {
    if (kpi.targetTab === 'budget' && onOpenBudget !== undefined) {
      onOpenBudget(kpi.projectFilter ?? 'all')
      return
    }
    setFilter(kpi.filter ?? 'all')
    setFocus(kpi.focus ?? 'all')
    resetPage()
  }
  const applyQuickFilter = useCallback((target: FinanceQuickFilter): void => {
    setFilter(target.filter)
    setFocus(target.focus ?? 'all')
    resetPage()
  }, [resetPage])
  const clearFilters = useCallback((): void => {
    setFilter('all')
    setFocus('all')
    setPriorityOnly(false)
    setQuery('')
    resetPage()
  }, [resetPage])
  const changePage = useCallback((next: number): void => {
    setPage(next)
    setSelectedId('')
    setQuestion('')
  }, [])
  const changeQuery = (next: string): void => {
    setQuery(next)
    resetPage()
  }
  const togglePriority = (): void => {
    setPriorityOnly(value => !value)
    resetPage()
  }
  const selectItem = (id: string): void => {
    setSelectedId(id)
    setQuestion('')
  }
  const ask = (prompt: string): void => {
    if (selected === undefined) return
    onAskAssistant?.(financeAssistantPrompt(selected, prompt))
  }
  return <div className={css.workbench}>
    <FinanceQuickActions actions={quick} onRequestWrite={onRequestWrite} onFilter={applyQuickFilter} />
    <div className={css.queueKpis} aria-label="财务概览">
      {queue.kpis.map(kpi => <button type="button" key={kpi.key} className={css.queueKpi} data-tone={kpi.tone}
        aria-pressed={kpi.focus === undefined ? filter === kpi.filter : focus === kpi.focus}
        onClick={() => { applyKpi(kpi) }}>
        <span>{kpi.label}</span><strong>{kpi.value}</strong><small>{kpi.detail}</small>
      </button>)}
    </div>
    {queue.notices.length > 0 && <div className={css.queueNotices} role="status">
      {queue.notices.map(notice => <span key={notice.key} className={css.queueNotice}>
        {notice.label}：{financeQueueStateLabel(notice.state)}
      </span>)}
    </div>}
    <div className={css.queueLayout}>
      <section className={css.queuePanel} aria-label="财务待办队列">
        <header className={css.queueHeader}>
          <div><h2>待办队列</h2><span>{loading ? '正在读取财务数据…'
            : `共 ${queue.items.length} 项${flat.length !== queue.items.length ? ` · 当前筛选 ${flat.length} 项` : ''}`}</span></div>
        </header>
        <div className={css.queueFilterBoard}>
          <div className={css.queueFilterRow}>
            <span className={css.queueFilterLabel}>事项状态</span>
            <div className={css.queueFilterOptions} role="group" aria-label="财务待办状态筛选">
              <button type="button" className={css.queueFilter} aria-pressed={!priorityOnly}
                onClick={() => { if (priorityOnly) togglePriority() }}>全部状态</button>
              <button type="button" className={css.queueFilter} aria-pressed={priorityOnly} onClick={togglePriority}>
                只看逾期与临期
              </button>
            </div>
          </div>
          <div className={css.queueFilterRow}>
            <span className={css.queueFilterLabel}>事项类型</span>
            <div className={css.queueFilterOptions} role="group" aria-label="工作项筛选">
              {FILTERS.map(item => <button type="button" key={item.key} className={css.queueFilter}
                aria-pressed={filter === item.key && focus === 'all'} onClick={() => { changeFilter(item.key) }}>
                {item.label} ({queue.counts[item.key]})
              </button>)}
            </div>
          </div>
        </div>
        <div className={css.queueTools}>
          <label className={css.queueSearch}>
            <span>搜索</span>
            <input type="search" className={css.queueSearchInput} aria-label="搜索财务待办"
              placeholder="按标题、编号、状态或负责人搜索" value={query}
              onChange={(event) => { changeQuery(event.target.value) }} />
          </label>
          {focus !== 'all' && <span className={css.focusFilter} role="status">当前筛选：{FOCUS_LABELS[focus]}</span>}
          {hasFilter && <button type="button" className={css.auxButton} onClick={clearFilters}>清除筛选</button>}
        </div>
        {loading && queue.items.length === 0 ? <FinanceEmptyState message="正在加载财务工作项…" />
          : groups.length === 0 ? <FinanceEmptyState
            message={queue.items.length === 0 ? '当前期间暂无待处理的财务事项。' : '没有符合当前筛选的待办事项。'}
            actionLabel={hasFilter ? '清除筛选' : undefined} onAction={hasFilter ? clearFilters : undefined} />
            : <>
              <div className={css.queueTableHead} aria-hidden="true">
                <span>事项名称</span><span>事项类型</span><span>金额 / 提示</span><span>事项说明</span><span>操作</span>
              </div>
              <div className={css.queueGroups}>
                {pageGroups.map(group => <section key={group.key} className={css.queueGroup}>
                  <h3 className={css.queueGroupTitle} data-danger={group.key === 'overdue' ? 'true' : undefined}>
                    {group.label} · {group.total}
                  </h3>
                  {group.items.map(item => <button type="button" key={item.id} className={`${css.queueItem} ${css.queueTableRow}`}
                    aria-current={selected?.id === item.id ? 'true' : undefined}
                    onClick={() => { selectItem(item.id) }}>
                    <span className={css.tableNameCell}>
                      <span className={css.queueItemTitle}>{item.title}</span>
                      <span className={css.tableInlineMeta}>
                        <span className={css.queueTag} data-tone={item.statusTone}>{item.status}</span>
                      </span>
                    </span>
                    <span className={css.tableTypeCell}>{FILTER_LABEL[item.filter]}</span>
                    <span className={css.tableSideCell}>
                      {item.amount !== undefined && <strong className={css.queueItemAmount}>{item.amount}</strong>}
                      {item.amountLabel !== undefined && <small>{item.amountLabel}</small>}
                      {item.amount === undefined && item.amountLabel === undefined && '— — —'}
                    </span>
                    <span className={css.tableDescCell}>
                      <span className={css.queueItemSummary}>{item.summary}</span>
                      <span className={css.queueItemMeta}>{item.meta}</span>
                      {item.tags.length > 0 && <span className={css.queueTags}>
                        {item.tags.map(tag => <span key={tag} className={css.queueTag}>{tag}</span>)}
                      </span>}
                    </span>
                    <span className={css.tableActionCell}>查看</span>
                  </button>)}
                </section>)}
              </div>
            </>}
        {flat.length > 0 && <FinancePagination page={range.page} pageCount={range.pageCount}
          onPage={changePage} ariaLabel="待办队列分页" />}
      </section>
      {selected !== undefined ? <FinanceDetailPanel
        title={selected.title} status={selected.status} statusTone={selected.statusTone} meta={selected.meta}
        amount={selected.amount} amountLabel={selected.amountLabel} summary={selected.summary}
        steps={selected.steps} fields={selected.fields} evidence={selected.evidence} nextStep={selected.nextStep}
        note={onRequestWrite === undefined ? undefined : '登记付款仅适用于已审批且单号有效的付款申请；提交前需二次确认，成功回执后自动刷新财务数据。'}
        actionHint={paymentAction?.hint}
        assistantPrompts={selected.assistantPrompts} question={question} onQuestionChange={setQuestion}
        onAsk={onAskAssistant === undefined ? undefined : ask}
        actions={[
          ...(writeAction !== undefined && onRequestWrite !== undefined ? [{ label: '登记付款', primary: true,
            onClick: () => { onRequestWrite(writeAction) } }] : []),
          ...(onDetails !== undefined && selected.detailId !== undefined ? [{ label: selected.detailLabel ?? '查看明细',
            onClick: () => { onDetails(selected.detailId ?? 'requests') } }] : []),
          ...(onOpenTab !== undefined && selected.tab !== undefined ? [{ label: `去${selected.tab === 'budget' ? '预算与成本' : selected.tab === 'documents' ? '单据台账' : '财务工作台'}`,
            onClick: () => { onOpenTab(selected.tab ?? 'home') } }] : []),
        ] satisfies readonly FinanceDetailAction[]} />
        : <aside className={css.detailPanel}><p className={css.queueEmpty}>选择左侧工作项查看单据链、证据与下一步。</p></aside>}
    </div>
  </div>
}
