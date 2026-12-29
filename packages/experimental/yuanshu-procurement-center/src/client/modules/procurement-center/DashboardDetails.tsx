/** 看板下钻容器：对同一统计集合排序分页，复用冻结操作列，无网络和写操作。 */
import { useCallback, useState } from 'react'

import { WorkbenchModal as Modal } from '../../shared/BusinessFormModal.tsx'
import type { ProcurementT } from './model.ts'
import { ArchiveTable } from '../../shared/ArchiveTable.tsx'
import { RecordPagination } from '../business-modules/RecordPagination.tsx'
import type { ProcurementRecord } from './dashboard-model.ts'
import { procurementDate, procurementNumber } from './viewmodel.ts'
import { moneyCents } from './dashboard-viewmodel.ts'
import { procurementStatus } from './dashboard-labels.ts'
import css from './dashboard-details.module.css'

function text(value: unknown) { return typeof value === 'string' || typeof value === 'number' ? String(value) : '' }

/** 统一表格列展示值；读取正式返回字段，不生成新业务字段。 */
export function dashboardDetailRows(records: readonly ProcurementRecord[], t: ProcurementT) {
  return records.map((row, index) => {
    const net = moneyCents(row.total_amount), tax = moneyCents(row.tax_amount)
    const gross = moneyCents(row.gross_amount)
    return { key: `${text(row.id)}:${index}`, cells: {
      code: text(row.code ?? row.material_code), name: text(row.supplier_name ?? row.name ?? row.material_name ?? row.purpose),
      status: row.order_date && row.status === 'partial' ? t('purchaseBoard.partialDelivery') : procurementStatus(row.status, t), date: procurementDate(text(row.promised_date ?? row.required_date)),
      created: procurementDate(text(row.order_date ?? row.created_at)), source: text(row.order_code),
      amount: procurementNumber(gross === undefined
        ? net === undefined || tax === undefined ? undefined : (net + tax) / 100 : gross / 100, true),
    }, amount: gross ?? (net === undefined || tax === undefined ? undefined : net + tax) }
  })
}

/** 每次打开固定统计记录快照，排序发生在分页之前。 */
export function DashboardDetails({ title, records, t, onClose }: {
  readonly title: string
  readonly records: readonly ProcurementRecord[]
  readonly t: ProcurementT
  readonly onClose: () => void
}) {
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState({ key: 'code', direction: 'asc' as 'asc' | 'desc' })
  const changeSort = useCallback((key: string) => {
    setPage(1)
    setSort(previous => ({ key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc' }))
  }, [])
  const all = dashboardDetailRows(records, t).sort((a, b) => {
    if (sort.key === 'amount') {
      if (a.amount === undefined) return b.amount === undefined ? 0 : 1
      if (b.amount === undefined) return -1
      return (a.amount - b.amount) * (sort.direction === 'asc' ? 1 : -1)
    }
    const value = (row: typeof a) => Object.entries(row.cells).find(([key]) => key === sort.key)?.[1] ?? ''
    return value(a).localeCompare(value(b), 'zh-CN', { numeric: true }) * (sort.direction === 'asc' ? 1 : -1)
  })
  const pages = Math.max(1, Math.ceil(all.length / 20)), current = Math.min(page, pages)
  const columns = [
    { key: 'code', label: t('purchaseBoard.code'), width: 180 }, { key: 'name', label: t('purchaseBoard.name'), width: 240 },
    { key: 'status', label: t('purchaseBoard.status') }, { key: 'amount', label: t('purchaseBoard.gross'), width: 150 },
    { key: 'created', label: t('purchaseBoard.created') }, { key: 'date', label: t('purchaseBoard.date'), width: 180 },
    { key: 'source', label: t('purchaseBoard.sourceOrder'), width: 180 },
  ]
  return <Modal open title={title} closeLabel={t('purchase.close')} onClose={onClose} className={css.dialog ?? ''}>
    <div className={css.body}>
      <div className={css.table}><ArchiveTable columns={columns} rows={all.slice((current - 1) * 20, current * 20)} sort={sort}
        onSort={changeSort} /></div>
      {all.length === 0 && <p>{t('purchaseBoard.empty')}</p>}
      <div className={css.total}>{t('purchaseBoard.total')}<strong>{all.length}</strong></div>
      <RecordPagination page={current} pageCount={pages} canGoNext={current < pages} resource="record" ariaLabel={title} t={t} onPage={setPage} />
    </div>
  </Modal>
}
