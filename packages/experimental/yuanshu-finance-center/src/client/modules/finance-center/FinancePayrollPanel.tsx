/** 工资批次只读容器：搜索、分页查看批次安全字段与对象级财务助手。 */
import { useCallback, useMemo, useState } from 'react'
import { FinanceDetailPanel } from './FinanceDetailPanel.tsx'
import { FinanceEmptyState } from './FinanceEmptyState.tsx'
import { FinancePagination } from './FinancePagination.tsx'
import type { FinancePayrollBoard } from './finance-payroll-model.ts'
import { financePayrollPrompt } from './finance-payroll-viewmodel.ts'
import { pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './finance-center.module.css'

/** 展示工资批次列表、选中批次详情与对象级助手入口；薪酬敏感字段不在此展开。 */
export function FinancePayrollPanel({ board, onAskAssistant }: {
  readonly board: FinancePayrollBoard
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const keyword = query.trim().toLowerCase()
  const hasQuery = query.trim() !== ''
  const visible = useMemo(() => board.items.filter(item => keyword === ''
    || [item.title, item.status, item.summary, item.meta, ...item.fields.map(field => `${field.label} ${field.value}`)]
      .join(' ').toLowerCase().includes(keyword)), [board.items, keyword])
  const range = pageWindow(visible.length, page)
  const pageItems = visible.slice(range.start, range.end)
  const selected = pageItems.find(item => item.id === selectedId) ?? pageItems[0]
  const clearQuery = (): void => { setQuery(''); setPage(1); setSelectedId(''); setQuestion('') }
  const changePage = useCallback((next: number) => { setPage(next); setSelectedId(''); setQuestion('') }, [])
  const ask = (prompt: string): void => {
    if (selected === undefined) return
    onAskAssistant?.(financePayrollPrompt(selected, prompt))
  }
  const ready = board.state === 'ready'
  return <div className={css.workbench}>
    <div className={css.queueLayout}>
      <section className={css.queuePanel} aria-label="工资批次">
        <header className={css.queueHeader}>
          <div><h2>工资批次</h2><span>{ready ? `共 ${board.items.length} 个批次` : board.stateLabel}</span></div>
        </header>
        <div className={css.ledgerTools}>
          <input className={css.ledgerSearch} aria-label="搜索工资批次" placeholder="搜索批次号、期间、状态或类型…"
            value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); setSelectedId('') }} />
          <span>{ready ? `${visible.length} 个匹配` : ''}</span>
          {hasQuery && <button type="button" className={css.auxButton} onClick={clearQuery}>清除搜索</button>}
        </div>
        {!ready ? <FinanceEmptyState message={board.note}
          tone={board.state === 'failure' || board.state === 'denied' ? 'alert' : 'status'} />
          : visible.length === 0 ? <FinanceEmptyState
            message={board.items.length === 0 ? board.note : '没有符合搜索条件的工资批次。'}
            actionLabel={hasQuery ? '清除搜索' : undefined} onAction={hasQuery ? clearQuery : undefined} />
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
          onPage={changePage} ariaLabel="工资批次分页" />}
      </section>
      {selected !== undefined ? <FinanceDetailPanel
        title={selected.title} status={selected.status} statusTone={selected.statusTone} meta={selected.meta}
        amount={selected.amount} amountLabel={selected.amountLabel} summary={selected.summary}
        fields={selected.fields} evidence={[]} note={board.note}
        assistantPrompts={selected.assistantPrompts} question={question} onQuestionChange={setQuestion}
        onAsk={onAskAssistant === undefined ? undefined : ask} />
        : <aside className={css.detailPanel}><p className={css.queueEmpty}>{ready ? '选择左侧工资批次查看安全字段与汇总参考。' : board.note}</p></aside>}
    </div>
  </div>
}
