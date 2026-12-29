// @vitest-environment jsdom
/** 列表分页验证：每页最多十条、每十个页码一组、上一页／下一页、点击页码和输入页码跳转。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { LIST_PAGE_SIZE, ListPagination, pageWindow, paginatedPageNumbers } from '../src/client/shared/ListPagination.tsx'

afterEach(cleanup)

it('每页十条，页码按十个一组切换，并支持点击页码、前后翻页和输入跳转', () => {
  expect(LIST_PAGE_SIZE).toBe(10)
  expect(pageWindow(25, 3)).toEqual({ page: 3, pageCount: 3, start: 20, end: 30 })
  expect(paginatedPageNumbers(3, 25)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  expect(paginatedPageNumbers(11, 25)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  expect(paginatedPageNumbers(21, 25)).toEqual([21, 22, 23, 24, 25])
  const onPage = vi.fn()
  render(<ListPagination page={2} pageCount={25} onPage={onPage} ariaLabel="测试分页" />)
  expect(screen.getByText('第 2 / 25 页 · 每页最多 10 条')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '第 5 页' }))
  expect(onPage).toHaveBeenLastCalledWith(5)
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(onPage).toHaveBeenLastCalledWith(3)
  fireEvent.click(screen.getByRole('button', { name: '上一页' }))
  expect(onPage).toHaveBeenLastCalledWith(1)
  fireEvent.change(screen.getByLabelText('跳转页码'), { target: { value: '23' } })
  fireEvent.click(screen.getByRole('button', { name: '跳转' }))
  expect(onPage).toHaveBeenLastCalledWith(23)
})

it('只有一页时不渲染分页控件', () => {
  const { container } = render(<ListPagination page={1} pageCount={1} onPage={() => {}} />)
  expect(container.textContent).toBe('')
})
