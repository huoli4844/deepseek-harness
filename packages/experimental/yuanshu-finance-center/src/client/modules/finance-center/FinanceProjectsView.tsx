/** 项目预算与成本页面：按项目对象查看预算、成本、分类证据，并提供预算新增与逐项更新入口。 */
import { useCallback, useMemo, useState } from 'react'
import { FinanceDetailPanel } from './FinanceDetailPanel.tsx'
import { FinanceEmptyState } from './FinanceEmptyState.tsx'
import { FinancePagination } from './FinancePagination.tsx'
import type { FinanceProjectFilter } from './finance-projects-model.ts'
import { financeProjectsPrompt } from './finance-projects-viewmodel.ts'
import type { FinanceProjectsBoard } from './finance-projects-model.ts'
import { financeBudgetCreateView, financeBudgetEditView } from './finance-write.ts'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './finance-center.module.css'

function entryText(entry: Readonly<Record<string, unknown>>, key: string): string {
  const value = entry[key]
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

function budgetSummary(entry: Readonly<Record<string, unknown>>): string {
  return [
    entryText(entry, 'budget_type') === '' ? undefined : `类型 ${entryText(entry, 'budget_type')}`,
    entryText(entry, 'budget_amount') === '' ? undefined : `预算 ${entryText(entry, 'budget_amount')}`,
    entryText(entry, 'committed_amount') === '' ? undefined : `已承诺 ${entryText(entry, 'committed_amount')}`,
    entryText(entry, 'forecast_amount') === '' ? undefined : `预测 ${entryText(entry, 'forecast_amount')}`,
    entryText(entry, 'remark') === '' ? undefined : `备注 ${entryText(entry, 'remark')}`,
  ].filter((item): item is string => item !== undefined).join(' · ')
}

const FILTERS: readonly { readonly key: FinanceProjectFilter; readonly label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'over', label: '超预算' },
  { key: 'incomplete', label: '预算或成本缺失' },
  { key: 'healthy', label: '预算正常' },
]

/** 展示项目预算与成本对象列表、选中项目详情与对象级助手入口。 */
export function FinanceProjectsView({ board, loading, initialFilter = 'all',
  onAskAssistant, access, onRequestWrite }: {
  readonly board: FinanceProjectsBoard
  readonly loading: boolean
  readonly initialFilter?: FinanceProjectFilter | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly access?: PersonalAccess | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
}) {
  const [filter, setFilter] = useState<FinanceProjectFilter>(initialFilter)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const keyword = query.trim().toLowerCase()
  const hasFilter = filter !== 'all' || query.trim() !== ''
  const visible = useMemo(() => board.items.filter(item => (filter === 'all' || item.filter === filter)
    && (keyword === '' || [item.title, item.status, item.summary, item.meta,
      ...item.fields.map(field => `${field.label} ${field.value}`)]
      .join(' ').toLowerCase().includes(keyword))),
  [board.items, filter, keyword])
  const range = pageWindow(visible.length, page)
  const pageItems = visible.slice(range.start, range.end)
  const selected = pageItems.find(item => item.id === selectedId) ?? pageItems[0]
  const createBudget = financeBudgetCreateView(selected?.projectCode, access)
  const budgetEntries = selected?.budgetEntries ?? []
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
    onAskAssistant?.(financeProjectsPrompt(selected, prompt))
  }
  return <div className={css.workbench}>
    <div className={css.queueLayout}>
      <section className={css.queuePanel} aria-label="项目预算与成本">
        <header className={css.queueHeader}>
          <div><h2>项目预算与成本</h2><span>{loading ? '正在读取项目财务…' : `共 ${board.items.length} 个项目`}</span></div>
          <div className={css.queueFilters} role="group" aria-label="项目筛选">
            {FILTERS.map(item => <button type="button" key={item.key} className={css.queueFilter}
              aria-pressed={filter === item.key}
              onClick={() => { setFilter(item.key); setPage(1); setSelectedId(''); setQuestion('') }}>
              {item.label} ({board.counts[item.key]})
            </button>)}
          </div>
        </header>
        <div className={css.ledgerTools}>
          <input className={css.ledgerSearch} aria-label="搜索项目" placeholder="搜索项目名称、编码或负责人…"
            value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); setSelectedId('') }} />
          <span>{visible.length} 个匹配</span>
          {hasFilter && <button type="button" className={css.auxButton} onClick={clearFilters}>清除筛选</button>}
        </div>
        {loading && board.items.length === 0 ? <FinanceEmptyState message="正在加载项目预算与成本…" />
          : visible.length === 0 ? <FinanceEmptyState
            message={board.items.length === 0 ? '当前暂无项目预算与成本数据。' : '没有符合当前筛选或搜索条件的项目。'}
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
          onPage={changePage} ariaLabel="项目预算与成本分页" />}
      </section>
      {selected !== undefined ? <FinanceDetailPanel
        title={selected.title} status={selected.status} statusTone={selected.statusTone} meta={selected.meta}
        amount={selected.amount} amountLabel={selected.amountLabel} summary={selected.summary}
        fields={selected.fields} evidence={selected.evidence} nextStep={selected.nextStep}
        note="预算差额不等于利润；分类与成本构成来自当前项目数据；预算新增与更新需二次确认，提交成功后自动重新读取财务数据。"
        extra={onRequestWrite === undefined ? undefined : <section className={css.budgetEntries} aria-label="预算分项">
          <header className={css.budgetEntriesHead}>
            <strong>预算分项</strong>
            <div className={css.budgetEntriesMeta}>
              <span>共 {budgetEntries.length} 项</span>
              <button type="button" className={css.detailAction} data-primary="true"
                disabled={createBudget.action === undefined} title={createBudget.hint}
                onClick={() => { if (createBudget.action !== undefined) onRequestWrite(createBudget.action) }}>新增预算</button>
            </div>
          </header>
          {createBudget.hint !== undefined && <p className={css.actionHint}>{createBudget.hint}</p>}
          {budgetEntries.length === 0
            ? <p className={css.actionHint}>当前项目未返回可逐项编辑的预算分项，可通过“新增预算”补充。</p>
            : <ul className={css.budgetList}>{budgetEntries.map((entry, index) => {
              const key = typeof entry.id === 'string' || typeof entry.id === 'number' ? String(entry.id) : String(index)
              const edit = financeBudgetEditView(selected.projectCode, entry, access)
              const summary = budgetSummary(entry)
              return <li key={key} className={css.budgetRow}>
                <span className={css.budgetRowMain}>
                  <strong>{entryText(entry, 'category') === '' ? '未分类预算' : entryText(entry, 'category')}</strong>
                  {summary !== '' && <small>{summary}</small>}
                </span>
                <button type="button" className={css.detailAction} disabled={edit.action === undefined}
                  title={edit.hint}
                  onClick={() => { if (edit.action !== undefined) onRequestWrite(edit.action) }}>编辑预算</button>
              </li>
            })}</ul>}
        </section>}
        assistantPrompts={selected.assistantPrompts} question={question} onQuestionChange={setQuestion}
        onAsk={onAskAssistant === undefined ? undefined : ask} />
        : <aside className={css.detailPanel}><p className={css.queueEmpty}>选择左侧项目查看预算、成本和分类证据。</p></aside>}
    </div>
  </div>
}
