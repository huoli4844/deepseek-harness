/** 综合看板只读明细容器：统一列宽、排序后分页及总数位置，不读取业务接口或执行写入。 */
import { useCallback, useState } from 'react'
import type { ProcurementT } from '../app/page-api.ts'
import { ArchiveTable, type ArchiveColumn, type ArchiveRow, type ArchiveSort } from './ArchiveTable.tsx'
import { WorkbenchModal } from './BusinessFormModal.tsx'
import { RecordPagination } from '../modules/business-modules/RecordPagination.tsx'
import css from './summary-details.module.css'

/** 打开一个统计快照，业务层提供排序后的实际行；翻页不重置拖动列宽。 */
export function SummaryDetails({ title, closeLabel, totalLabel, emptyLabel, columns, getRows, t, onClose }: {
  readonly title: string
  readonly closeLabel: string
  readonly totalLabel: string
  readonly emptyLabel: string
  readonly columns: readonly ArchiveColumn[]
  readonly getRows: (sort: ArchiveSort) => readonly ArchiveRow[]
  readonly t: ProcurementT
  readonly onClose: () => void
}) {
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<ArchiveSort>({ key: 'created', direction: 'desc' })
  const changeSort = useCallback((key: string) => {
    setPage(1)
    setSort(previous => ({ key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc' }))
  }, [])
  const rows = getRows(sort), pages = Math.max(1, Math.ceil(rows.length / 20)), current = Math.min(page, pages)
  return <WorkbenchModal open title={title} closeLabel={closeLabel} onClose={onClose} className={css.dialog ?? ''}>
    <div className={css.body}><div className={css.table}>
      <ArchiveTable columns={columns} rows={rows.slice((current - 1) * 20, current * 20)} stickyHeader sort={sort}
        onSort={changeSort} />
      {rows.length === 0 && <p>{emptyLabel}</p>}
    </div><div className={css.total}>{totalLabel}<strong>{rows.length}</strong></div>
    <RecordPagination resource="record" page={current} pageCount={pages} canGoNext={current < pages}
      ariaLabel={title} t={t} onPage={setPage} />
    </div>
  </WorkbenchModal>
}
