/** 人力专题通用档案表格：按展示单元格值排序、分页并复用统一档案表格。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArchiveTable } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveColumn, ArchiveRow, ArchiveSort } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

function cellText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (typeof value === 'object' && value !== null) {
    const text: unknown = Reflect.get(value, 'text')
    return typeof text === 'string' ? text : ''
  }
  return ''
}

function sortRows(rows: readonly ArchiveRow[], sort: ArchiveSort): readonly ArchiveRow[] {
  const direction = sort.direction === 'asc' ? 1 : -1
  return [...rows].sort((left, right) => {
    const leftValue = left.cells[sort.key]
    const rightValue = right.cells[sort.key]
    if (typeof leftValue === 'number' && typeof rightValue === 'number') {
      return (leftValue - rightValue) * direction
    }
    return cellText(leftValue).localeCompare(cellText(rightValue), 'zh-CN', { numeric: true }) * direction
  })
}

/**
 * 渲染可排序、可分页的档案表格；排序只作用于当前已格式化的单元格展示值。
 * @param props - 列定义、表格行、可选初始排序、筛选重置键与分页名称。
 * @returns 统一档案表格与分页控件。
 */
export function HrArchiveTable({ columns, rows, initialSort, resetKey = '', ariaLabel = '列表分页' }: {
  readonly columns: readonly ArchiveColumn[]
  readonly rows: readonly ArchiveRow[]
  readonly initialSort?: ArchiveSort | undefined
  /** 筛选条件变化键；变化时回到第一页。 */
  readonly resetKey?: string | undefined
  /** 分页导航的无障碍名称。 */
  readonly ariaLabel?: string | undefined
}) {
  const [sort, setSort] = useState<ArchiveSort>(() => initialSort ?? {
    key: columns[0]?.key ?? '', direction: 'asc',
  })
  const [page, setPage] = useState(1)
  useEffect(() => { setPage(1) }, [resetKey])
  const onSort = useCallback((key: string) => {
    setSort(previous => ({
      key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc',
    }))
  }, [])
  const data = useMemo(() => sortRows(rows, sort), [rows, sort])
  const range = pageWindow(data.length, page)
  const pageRows = data.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])
  return <>
    <ArchiveTable columns={columns} rows={pageRows} sort={sort} onSort={onSort} />
    <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel={ariaLabel} />
  </>
}
