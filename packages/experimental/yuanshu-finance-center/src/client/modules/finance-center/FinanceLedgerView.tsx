/** 单据台账容器：按类别和关键字检索合同、发票、付款申请，并展示选中对象详情。 */
import { useCallback, useMemo, useState } from 'react'
import { FinanceDetailPanel } from './FinanceDetailPanel.tsx'
import { FinanceEmptyState } from './FinanceEmptyState.tsx'
import { FinancePagination } from './FinancePagination.tsx'
import type { FinanceLedger, FinanceLedgerFilter, FinanceLedgerKind } from './finance-ledger-model.ts'
import { financeLedgerPrompt } from './finance-ledger-viewmodel.ts'
import { financeInvoiceActionView, financeInvoiceCreateView, financePaymentActionView } from './finance-write.ts'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './finance-center.module.css'

const FILTERS: readonly { readonly key: FinanceLedgerFilter; readonly label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'contract', label: '合同' },
  { key: 'invoice', label: '发票' },
  { key: 'request', label: '付款申请' },
]

const KIND_TITLES: Readonly<Record<FinanceLedgerKind, string>> = {
  contract: '合同台账', invoice: '发票台账', request: '付款申请',
}

/** 展示只读单据台账与选中对象的关联证据；传入 kind 时固定为单类台账。 */
export function FinanceLedgerView({ ledger, loading, onAskAssistant, kind, access, onRequestWrite }: {
  readonly ledger: FinanceLedger
  readonly loading: boolean
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly kind?: FinanceLedgerKind | undefined
  readonly access?: PersonalAccess | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
}) {
  const [filter, setFilter] = useState<FinanceLedgerFilter>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const keyword = query.trim().toLowerCase()
  const hasFilter = query.trim() !== '' || (kind === undefined && filter !== 'all')
  const scoped = useMemo(() => kind === undefined ? ledger.items
    : ledger.items.filter(item => item.kind === kind), [ledger.items, kind])
  const visible = useMemo(() => scoped.filter(item => (kind !== undefined || filter === 'all' || item.kind === filter)
    && (keyword === '' || [item.title, item.status, item.summary, item.meta, item.amount ?? '', item.amountLabel ?? '',
      ...item.fields.map(field => `${field.label} ${field.value}`),
      ...item.evidence.map(evidence => `${evidence.title} ${evidence.description}`)]
      .join(' ').toLowerCase().includes(keyword))),
  [scoped, kind, filter, keyword])
  const range = pageWindow(visible.length, page)
  const pageItems = visible.slice(range.start, range.end)
  const selected = pageItems.find(item => item.id === selectedId) ?? pageItems[0]
  const invoiceAction = selected?.invoice === undefined ? undefined : financeInvoiceActionView(selected.invoice, access)
  const paymentAction = selected?.payment === undefined ? undefined : financePaymentActionView(selected.payment, access)
  const actionView = invoiceAction ?? paymentAction
  const writeAction = onRequestWrite === undefined ? undefined : actionView?.action
  const actionLabel = selected?.invoice === undefined ? '登记付款' : '更新发票'
  const invoiceCreate = kind === 'invoice' ? financeInvoiceCreateView(access) : undefined
  const clearFilters = (): void => {
    setFilter('all')
    setQuery('')
    setPage(1)
    setSelectedId('')
    setQuestion('')
  }
  const changePage = useCallback((next: number) => { setPage(next); setSelectedId(''); setQuestion('') }, [])
  const ask = (prompt: string): void => {
    if (selected === undefined) return
    onAskAssistant?.(financeLedgerPrompt(selected, prompt))
  }
  return <div className={css.workbench}>
    <div className={css.queueLayout}>
      <section className={css.queuePanel} aria-label="财务单据台账">
        <header className={css.queueHeader}>
          <div><h2>{kind === undefined ? '单据台账' : KIND_TITLES[kind]}</h2>
            <span>{loading ? '正在读取财务数据…' : `共 ${scoped.length} 条记录`}</span></div>
          {kind === undefined && <div className={css.queueFilters} role="group" aria-label="单据类别筛选">
            {FILTERS.map(item => <button type="button" key={item.key} className={css.queueFilter}
              aria-pressed={filter === item.key}
              onClick={() => { setFilter(item.key); setPage(1); setSelectedId(''); setQuestion('') }}>
              {item.label} ({ledger.counts[item.key]})
            </button>)}
          </div>}
        </header>
        <div className={css.ledgerTools}>
          <input className={css.ledgerSearch} aria-label="搜索单据" placeholder="搜索单号、状态、关联对象或金额…"
            value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); setSelectedId('') }} />
          <span>{visible.length} 条匹配</span>
          {hasFilter && <button type="button" className={css.auxButton} onClick={clearFilters}>清除筛选</button>}
          {kind === 'invoice' && onRequestWrite !== undefined && invoiceCreate !== undefined && (
            <button type="button" className={css.ledgerAction} disabled={invoiceCreate.action === undefined}
              title={invoiceCreate.action === undefined ? invoiceCreate.hint : undefined}
              onClick={() => { if (invoiceCreate.action !== undefined) onRequestWrite(invoiceCreate.action) }}>
              新建发票
            </button>
          )}
        </div>
        {loading && scoped.length === 0 ? <FinanceEmptyState message="正在加载单据台账…" />
          : visible.length === 0 ? <FinanceEmptyState
            message={scoped.length === 0 ? '当前台账暂无记录。' : '没有符合当前筛选或搜索条件的单据。'}
            actionLabel={hasFilter ? '清除筛选' : undefined} onAction={hasFilter ? clearFilters : undefined} />
            : <div className={css.queueGroups}>
              {pageItems.map(item => <button type="button" key={item.id} className={css.queueItem}
                aria-current={selected?.id === item.id ? 'true' : undefined}
                onClick={() => { setSelectedId(item.id); setQuestion('') }}>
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
                </span>
              </button>)}
            </div>}
        {visible.length > 0 && <FinancePagination page={range.page} pageCount={range.pageCount}
          onPage={changePage} ariaLabel="单据台账分页" />}
      </section>
      {selected !== undefined ? <FinanceDetailPanel
        title={selected.title} status={selected.status} statusTone={selected.statusTone} meta={selected.meta}
        amount={selected.amount} amountLabel={selected.amountLabel} summary={selected.summary}
        fields={selected.fields} evidence={selected.evidence}
        note={onRequestWrite === undefined
          ? '只读台账：用于单据检索与关联核对；处理动作请回到财务工作台。'
          : kind === 'invoice'
            ? '发票台账支持新建发票与更新基础信息；提交前需二次确认，成功回执后自动刷新财务数据。'
            : '付款申请台账仅对已审批且单号有效的记录提供登记付款；提交前需二次确认，成功回执后自动刷新财务数据。'}
        actionHint={actionView?.hint}
        actions={writeAction !== undefined && onRequestWrite !== undefined ? [{ label: actionLabel, primary: true,
          onClick: () => { onRequestWrite(writeAction) } }] : undefined}
        assistantPrompts={selected.assistantPrompts} question={question} onQuestionChange={setQuestion}
        onAsk={onAskAssistant === undefined ? undefined : ask} />
        : <aside className={css.detailPanel}><p className={css.queueEmpty}>选择左侧单据查看字段与关联证据。</p></aside>}
    </div>
  </div>
}
