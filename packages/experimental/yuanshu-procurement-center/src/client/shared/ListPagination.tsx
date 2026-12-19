/* jscpd:ignore-start */
/** 客户端列表分页：统一每页条数上限、页码切片和翻页控件。 */
import css from './list-pagination.module.css'

/** 所有业务列表每页最多展示的记录数，按常见屏幕高度控制在单屏内。 */
export const LIST_PAGE_SIZE = 10

/** 根据记录总数和当前页计算有效页码与切片范围，数据收缩时自动收敛到最后一页。 */
export function pageWindow(total: number, page: number, pageSize = LIST_PAGE_SIZE): {
  readonly page: number
  readonly pageCount: number
  readonly start: number
  readonly end: number
} {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount)
  return { page: current, pageCount, start: (current - 1) * pageSize, end: current * pageSize }
}

/** 展示当前页、每页上限、前后翻页和指定页跳转；只有一页时不渲染。 */
export function ListPagination({ page, pageCount, onPage, disabled = false, ariaLabel = '分页' }: {
  readonly page: number
  readonly pageCount: number
  readonly onPage: (page: number) => void
  readonly disabled?: boolean
  readonly ariaLabel?: string
}) {
  if (pageCount <= 1) return null
  return <nav className={css.pagination} aria-label={ariaLabel}>
    <span>第 {page} / {pageCount} 页 · 每页最多 {LIST_PAGE_SIZE} 条</span>
    <button type="button" disabled={disabled || page <= 1} onClick={() => { onPage(page - 1) }}>上一页</button>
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
/* jscpd:ignore-end */
