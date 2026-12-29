/** 财务列表分页纯逻辑：计算当前十页组的可点击页码，不依赖 React 或网络。 */

/**
 * 计算当前页所在十页组的可点击页码，最后一组以实际总页数为上限。
 * @param page - 当前页码。
 * @param pageCount - 总页数。
 * @returns 最多十个连续页码。
 */
export function financePageNumbers(page: number, pageCount: number): readonly number[] {
  const start = Math.floor((Math.max(1, page) - 1) / 10) * 10 + 1
  return Array.from({ length: Math.max(0, Math.min(10, pageCount - start + 1)) }, (_, index) => start + index)
}
