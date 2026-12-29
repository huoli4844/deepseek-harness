/** 财务列表分页条：保留上一页、下一页、可点击页码与输入页码跳转，不发起请求。 */
import { LIST_PAGE_SIZE } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { financePageNumbers } from './finance-pagination-viewmodel.ts'
import css from './finance-center.module.css'

/** 渲染财务列表分页条；只有一页时不渲染。 */
export function FinancePagination({ page, pageCount, onPage, ariaLabel = '分页' }: {
  readonly page: number
  readonly pageCount: number
  readonly onPage: (page: number) => void
  readonly ariaLabel?: string
}) {
  if (pageCount <= 1) return null
  const numbers = financePageNumbers(page, pageCount)
  return <nav className={css.pager} aria-label={ariaLabel}>
    <span>第 {page} / {pageCount} 页 · 每页最多 {LIST_PAGE_SIZE} 条</span>
    <button type="button" disabled={page <= 1} onClick={() => { onPage(page - 1) }}>上一页</button>
    {numbers.map(number => <button type="button" key={number} className={css.pagerNumber}
      aria-label={`第 ${number} 页`} aria-current={number === page ? 'page' : undefined}
      data-active={number === page ? 'true' : undefined}
      onClick={() => { onPage(number) }}>{number}</button>)}
    <button type="button" disabled={page >= pageCount} onClick={() => { onPage(page + 1) }}>下一页</button>
    <form onSubmit={(event) => {
      event.preventDefault()
      const value = Number(new FormData(event.currentTarget).get('page'))
      if (Number.isInteger(value)) onPage(Math.min(Math.max(1, value), pageCount))
    }}>
      <input name="page" type="number" min={1} max={pageCount} required aria-label="跳转页码" placeholder="页码" />
      <button type="submit">跳转</button>
    </form>
  </nav>
}
