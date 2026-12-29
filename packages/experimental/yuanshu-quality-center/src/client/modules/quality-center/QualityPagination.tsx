/** 质量列表分页：保留上一页、下一页、可点击页码与输入页码跳转，不依赖平台分页组件的页码交互。 */
import { LIST_PAGE_SIZE } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './quality-center.module.css'

/**
 * 计算当前页所在十页组的可点击页码，最后一组以实际总页数为上限。
 * @param page - 当前页码。
 * @param pageCount - 总页数。
 * @returns 最多十个连续页码。
 */
export function qualityPageNumbers(page: number, pageCount: number): readonly number[] {
  const start = Math.floor((page - 1) / 10) * 10 + 1
  return Array.from({ length: Math.max(0, Math.min(10, pageCount - start + 1)) }, (_, index) => start + index)
}

/**
 * 渲染质量列表分页条；只有一页时不渲染。
 * @param props - 当前页、总页数、翻页回调、禁用状态与无障碍标签。
 * @returns 分页导航。
 */
export function QualityPagination({ page, pageCount, onPage, disabled = false, ariaLabel = '分页' }: {
  readonly page: number
  readonly pageCount: number
  readonly onPage: (page: number) => void
  readonly disabled?: boolean
  readonly ariaLabel?: string
}) {
  if (pageCount <= 1) return null
  const numbers = qualityPageNumbers(page, pageCount)
  return <nav className={css.pager} aria-label={ariaLabel}>
    <span>第 {page} / {pageCount} 页 · 每页最多 {LIST_PAGE_SIZE} 条</span>
    <button type="button" disabled={disabled || page <= 1} onClick={() => { onPage(page - 1) }}>上一页</button>
    {numbers.map(number => <button type="button" key={number} className={css.pagerNumber}
      aria-label={`第 ${number} 页`} aria-current={number === page ? 'page' : undefined}
      data-active={number === page ? 'true' : undefined}
      disabled={disabled} onClick={() => { onPage(number) }}>{number}</button>)}
    <button type="button" disabled={disabled || page >= pageCount} onClick={() => { onPage(page + 1) }}>下一页</button>
    <form onSubmit={(event) => {
      event.preventDefault()
      const value = Number(new FormData(event.currentTarget).get('page'))
      if (Number.isInteger(value)) onPage(Math.min(Math.max(1, value), pageCount))
    }}>
      <input name="page" type="number" min={1} max={pageCount} required aria-label="跳转页码" placeholder="页码" />
      <button type="submit" disabled={disabled}>跳转</button>
    </form>
  </nav>
}
