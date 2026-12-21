/** 人力专题通用档案表格：按展示单元格值排序并复用统一档案表格。 */
import { useCallback, useMemo, useState } from 'react'
import { ArchiveTable } from '../../shared/ArchiveTable.tsx'
import type { ArchiveColumn, ArchiveRow, ArchiveSort } from '../../shared/ArchiveTable.tsx'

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
 * 渲染可排序的档案表格；排序只作用于当前已格式化的单元格展示值。
 * @param props - 列定义、表格行与可选初始排序。
 * @returns 统一档案表格。
 */
export function HrArchiveTable({ columns, rows, initialSort }: {
  readonly columns: readonly ArchiveColumn[]
  readonly rows: readonly ArchiveRow[]
  readonly initialSort?: ArchiveSort | undefined
}) {
  const [sort, setSort] = useState<ArchiveSort>(() => initialSort ?? {
    key: columns[0]?.key ?? '', direction: 'asc',
  })
  const onSort = useCallback((key: string) => {
    setSort(previous => ({
      key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc',
    }))
  }, [])
  const data = useMemo(() => sortRows(rows, sort), [rows, sort])
  return <ArchiveTable columns={columns} rows={data} sort={sort} onSort={onSort} />
}
