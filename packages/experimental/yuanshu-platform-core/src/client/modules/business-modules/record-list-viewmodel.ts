/** 计算列表分页的页码分组，不依赖请求或组件。 */

/** 返回当前组的可点击页码，每组至多十个。 */
export function recordPageNumbers(page: number, pageCount: number | undefined): readonly number[] {
  if (pageCount === undefined) return [page]
  const start = Math.floor((page - 1) / 10) * 10 + 1
  return Array.from({ length: Math.min(10, pageCount - start + 1) }, (_, index) => start + index)
}
