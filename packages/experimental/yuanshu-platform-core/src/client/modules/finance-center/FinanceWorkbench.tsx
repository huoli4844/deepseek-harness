/** 财务工作台容器：维护队列筛选、选中工作项与对象级助手输入，组合队列和详情。 */
import { useCallback, useMemo, useState } from 'react'
import { FinanceDetailPanel } from './FinanceDetailPanel.tsx'
import type { FinanceDetailAction } from './FinanceDetailPanel.tsx'
import type { FinanceQueue, FinanceQueueFilter, FinanceTabId, FinanceWorkItem } from './finance-queue-model.ts'
import { financeAssistantPrompt, financeQueueStateLabel } from './finance-queue-viewmodel.ts'
import { financePaymentActionView } from './finance-write.ts'
import type { FinanceDetailId } from './model.ts'
import type { BusinessWriteAction } from '../../shared/business-write.ts'
import type { PersonalAccess } from '../../shared/personal-identity.ts'
import { ListPagination, pageWindow } from '../../shared/ListPagination.tsx'
import css from './finance-center.module.css'

const FILTERS: readonly { readonly key: FinanceQueueFilter; readonly label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'payments', label: '付款' },
  { key: 'invoices', label: '发票' },
  { key: 'projects', label: '项目' },
  { key: 'payroll', label: '工资' },
]

/** 展示财务待办队列、选中项详情与对象级助手入口。 */
export function FinanceWorkbench({ queue, loading, onDetails, onOpenTab, onAskAssistant, access, onRequestWrite,
  showKpis = true }: {
  readonly queue: FinanceQueue
  readonly loading: boolean
  readonly onDetails?: ((detailId: FinanceDetailId) => void) | undefined
  readonly onOpenTab?: ((tab: FinanceTabId) => void) | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly access?: PersonalAccess | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
  /** 总览页已展示指标卡时，下方队列不再重复渲染 KPI 行。 */
  readonly showKpis?: boolean | undefined
}) {
  const [filter, setFilter] = useState<FinanceQueueFilter>('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const groups = useMemo(() => queue.groups.map(group => ({
    ...group, items: group.items.filter(item => filter === 'all' || item.filter === filter),
  })).filter(group => group.items.length > 0), [queue.groups, filter])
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
  const changeFilter = (next: FinanceQueueFilter): void => {
    setFilter(next)
    setPage(1)
    setSelectedId('')
    setQuestion('')
  }
  const changePage = useCallback((next: number): void => {
    setPage(next)
    setSelectedId('')
    setQuestion('')
  }, [])
  const selectItem = (id: string): void => {
    setSelectedId(id)
    setQuestion('')
  }
  const ask = (prompt: string): void => {
    if (selected === undefined) return
    onAskAssistant?.(financeAssistantPrompt(selected, prompt))
  }
  return <div className={css.workbench}>
    {showKpis && <div className={css.queueKpis} aria-label="财务概览">
      {queue.kpis.map(kpi => <button type="button" key={kpi.key} className={css.queueKpi} data-tone={kpi.tone}
        aria-pressed={kpi.filter !== undefined && filter === kpi.filter}
        onClick={() => { changeFilter(kpi.filter ?? 'all') }}>
        <span>{kpi.label}</span><strong>{kpi.value}</strong><small>{kpi.detail}</small>
      </button>)}
    </div>}
    {queue.notices.length > 0 && <div className={css.queueNotices} role="status">
      {queue.notices.map(notice => <span key={notice.key} className={css.queueNotice}>
        {notice.label}：{financeQueueStateLabel(notice.state)}
      </span>)}
    </div>}
    <div className={css.queueLayout}>
      <section className={css.queuePanel} aria-label="财务待办队列">
        <header className={css.queueHeader}>
          <div><h2>待办队列</h2><span>{loading ? '正在读取财务快照…' : `共 ${queue.items.length} 项`}</span></div>
          <div className={css.queueFilters} role="group" aria-label="工作项筛选">
            {FILTERS.map(item => <button type="button" key={item.key} className={css.queueFilter}
              aria-pressed={filter === item.key} onClick={() => { changeFilter(item.key) }}>
              {item.label} ({queue.counts[item.key]})
            </button>)}
          </div>
        </header>
        {loading && queue.items.length === 0 ? <p className={css.queueEmpty}>正在加载财务工作项…</p>
          : groups.length === 0 ? <p className={css.queueEmpty}>当前筛选下没有待处理工作项。</p>
            : <div className={css.queueGroups}>
              {pageGroups.map(group => <section key={group.key} className={css.queueGroup}>
                <h3 className={css.queueGroupTitle} data-danger={group.key === 'overdue' ? 'true' : undefined}>
                  {group.label} · {group.total}
                </h3>
                {group.items.map(item => <button type="button" key={item.id} className={css.queueItem}
                  aria-current={selected?.id === item.id ? 'true' : undefined}
                  onClick={() => { selectItem(item.id) }}>
                  <span className={css.queueItemMain}>
                    <span className={css.queueItemTitle}>
                      {item.title}
                      <span className={css.queueTag} data-tone={item.statusTone}>{item.status}</span>
                    </span>
                    <span className={css.queueItemSummary}>{item.summary}</span>
                    <span className={css.queueItemMeta}>{item.meta}</span>
                  </span>
                  <span className={css.queueItemSide}>
                    {item.amount !== undefined && <strong className={css.queueItemAmount}>{item.amount}</strong>}
                    {item.amountLabel !== undefined && <small>{item.amountLabel}</small>}
                    {item.tags.length > 0 && <span className={css.queueTags}>
                      {item.tags.map(tag => <span key={tag} className={css.queueTag}>{tag}</span>)}
                    </span>}
                  </span>
                </button>)}
              </section>)}
            </div>}
        {flat.length > 0 && <ListPagination page={range.page} pageCount={range.pageCount}
          onPage={changePage} ariaLabel="待办队列分页" />}
      </section>
      {selected !== undefined ? <FinanceDetailPanel
        title={selected.title} status={selected.status} statusTone={selected.statusTone} meta={selected.meta}
        amount={selected.amount} amountLabel={selected.amountLabel} summary={selected.summary}
        steps={selected.steps} fields={selected.fields} evidence={selected.evidence} nextStep={selected.nextStep}
        note={onRequestWrite === undefined ? undefined : '写操作仅覆盖已审批且具真实编号的付款申请；登记付款需二次确认，成功回执后自动刷新财务数据。'}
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
