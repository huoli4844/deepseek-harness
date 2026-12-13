/** 管理分析快照表；仅编排已完整读取集合的排序和分页，不发起后台搜索。 */
import { useCallback, useMemo, useState } from 'react'
import { ArchiveTable } from '../ArchiveTable.tsx'
import type { ArchiveColumn, ArchiveRow, ArchiveSort } from '../ArchiveTable.tsx'
import css from './management.module.css'

function cell(row: ArchiveRow, key: string): string | number {
  const value = row.cells[key]
  return typeof value === 'object' ? value.text : value ?? ''
}
/** 完整分析集合在本地排序分页；固定工具区与表格内部滚动。 */
export function SnapshotTable({ title, hint, columns, rows, empty = '当前范围没有记录' }: {
  readonly title: string
  readonly hint: string
  readonly columns: readonly ArchiveColumn[]
  readonly rows: readonly ArchiveRow[]
  readonly empty?: string
}) {
  const [sort, setSort] = useState<ArchiveSort>({ key: columns[0]?.key ?? '', direction: 'asc' })
  const [page, setPage] = useState(1)
  const sorted = useMemo(() => [...rows].sort((a, b) => {
    const left = cell(a, sort.key), right = cell(b, sort.key)
    const compare = typeof left === 'number' && typeof right === 'number' ? left - right
      : String(left).localeCompare(String(right), 'zh-CN', { numeric: true })
    return compare * (sort.direction === 'asc' ? 1 : -1)
  }), [rows, sort])
  const pages = Math.max(1, Math.ceil(rows.length / 10)), current = Math.min(page, pages)
  const start = Math.floor((current - 1) / 10) * 10 + 1
  const changeSort = useCallback((key: string) => {
    setPage(1)
    setSort(previous => ({ key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc' }))
  }, [])
  return <section className={css.section} aria-label={title}><header><h2>{title}</h2><span>{hint}</span></header>
    <div className={css.table}><ArchiveTable columns={columns} rows={sorted.slice((current - 1) * 10, current * 10)}
      sort={sort} onSort={changeSort} stickyHeader />
    {!rows.length && <p className={css.note}>{empty}</p>}</div>
    <div className={css.total}>当前分析记录<strong>{rows.length}</strong></div>
    <nav className={css.pagination} aria-label={`${title}分页`}>
      <button disabled={current === 1} onClick={() => { setPage(current - 1) }}>上一页</button>
      {Array.from({ length: Math.min(10, pages - start + 1) }, (_, i) => start + i).map(number =>
        <button key={number} aria-current={number === current ? 'page' : undefined}
          onClick={() => { setPage(number) }}>{number}</button>)}
      <button disabled={current === pages} onClick={() => { setPage(current + 1) }}>下一页</button>
      <span>第 {current} / {pages} 页</span><label>跳至<input type="number" min={1} max={pages} value={current}
        onChange={(event) => { const value = Number(event.target.value)
          if (Number.isInteger(value) && value >= 1 && value <= pages) setPage(value) }} />页</label>
    </nav>
  </section>
}
