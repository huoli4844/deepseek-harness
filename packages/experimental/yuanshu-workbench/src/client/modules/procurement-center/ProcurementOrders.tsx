/** 采购订单列表与只读详情：复用固定操作列、列宽拖动与分页，不访问网络或修改数据。 */
import { Button, IconInfoOutlineRegular, Input, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal as Modal } from '../../shared/BusinessFormModal.tsx'
import type { WorkbenchT } from '../../app/page-api.ts'
import { ArchiveTable } from '../../shared/ArchiveTable.tsx'
import { RecordPagination } from '../business-modules/RecordPagination.tsx'
import type { OrderSort, ProcurementQuery, PurchaseOrder, ReadResult } from './model.ts'
import { ProcurementReadState } from './ProcurementOverview.tsx'
import { procurementDate, procurementNumber } from './viewmodel.ts'
import css from './procurement.module.css'

/** 工具栏采用后台关键词查询；交付筛选明确基于完整检索结果。 */
export function ProcurementSearch({ t, keyword, focus, busy, onKeyword, onFocus, onSearch, onReset }: {
  readonly t: WorkbenchT
  readonly keyword: string
  readonly focus: ProcurementQuery['focus']
  readonly busy: boolean
  readonly onKeyword: (keyword: string) => void
  readonly onFocus: (focus: ProcurementQuery['focus']) => void
  readonly onSearch: () => void
  readonly onReset: () => void
}) {
  return <form className={css.search} onSubmit={(event) => { event.preventDefault(); onSearch() }}>
    <Input aria-label={t('purchase.keyword')} placeholder={t('purchase.keywordHint')} value={keyword}
      onChange={(event) => { onKeyword(event.currentTarget.value) }} />
    <select aria-label={t('purchase.focus')} value={focus} onChange={(event) => {
      const value = event.currentTarget.value
      if (value === 'all' || value === 'overdue' || value === 'undated') onFocus(value)
    }}>
      <option value="all">{t('purchase.all')}</option>
      <option value="overdue">{t('purchase.overdue')}</option>
      <option value="undated">{t('purchase.undated')}</option>
    </select>
    <Button type="submit" size="sm" disabled={busy}>{t('purchase.search')}</Button>
    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onReset}>{t('purchase.reset')}</Button>
  </form>
}

/** 表头排序发生在完整结果分页之前，表格实例在搜索分页期间保持列宽。 */
export function ProcurementOrders({ t, rows, page, total, pages, sort, loading, result, onSort, onPage, onDetails }: {
  readonly t: WorkbenchT
  readonly rows: readonly PurchaseOrder[]
  readonly page: number
  readonly total: number
  readonly pages: number
  readonly sort: OrderSort
  readonly loading: boolean
  readonly result: ReadResult<unknown> | undefined
  readonly onSort: (key: string) => void
  readonly onPage: (page: number) => void
  readonly onDetails: (id: string) => void
}) {
  const columns = [
    { key: 'code', label: t('purchase.code'), width: 180 }, { key: 'supplier', label: t('purchase.supplier'), width: 220 },
    { key: 'amount', label: t('purchase.amount'), width: 150 }, { key: 'orderDate', label: t('purchase.orderDate') },
    { key: 'promisedDate', label: t('purchase.promisedDate') }, { key: 'delayDays', label: t('purchase.delayDays') },
  ]
  return <section className={css.orders} aria-label={t('purchase.list')}>
    <div className={css.tableRegion}>
      <ArchiveTable columns={columns} sort={sort} onSort={onSort} stickyHeader actionsLabel={t('purchase.actions')}
        rows={rows.map(row => ({ key: row.id, cells: { code: row.code, supplier: row.supplier,
          amount: procurementNumber(row.amount, true), orderDate: procurementDate(row.orderDate),
          promisedDate: procurementDate(row.promisedDate), delayDays: procurementNumber(row.delayDays) } }))}
        renderActions={key => <Tooltip label={t('purchase.details')} portal>
          <Button size="sm" variant="toolbar" aria-label={t('purchase.details')} icon={<IconInfoOutlineRegular size={16} />}
            onClick={() => { onDetails(String(key)) }} />
        </Tooltip>} />
      <ProcurementReadState result={result} loading={loading} t={t} />
      {!loading && result?.state === 'ready' && total === 0 && <p>{t('purchase.empty')}</p>}
    </div>
    <div className={css.total}><span>{t('purchase.total')}</span><strong>{result?.state === 'ready' ? total : '— — —'}</strong></div>
    <RecordPagination resource="record" ariaLabel={t('purchase.list')} t={t} page={page} pageCount={pages} canGoNext={page < pages && !loading} onPage={onPage} />
  </section>
}

/** 详情弹窗展示同一次检索中的正式订单字段，不虚构状态枚举或新建写动作。 */
export function ProcurementDetails({ order, t, onClose }: {
  readonly order: PurchaseOrder | undefined
  readonly t: WorkbenchT
  readonly onClose: () => void
}) {
  const fields = order === undefined ? [] : [
    ['purchase.code', order.code], ['purchase.supplier', order.supplier], ['purchase.amount', procurementNumber(order.amount, true)],
    ['purchase.orderDate', procurementDate(order.orderDate)], ['purchase.promisedDate', procurementDate(order.promisedDate)],
    ['purchase.delayDays', procurementNumber(order.delayDays)],
    ['purchase.risk', t(order.overdue === undefined ? 'purchase.unknown' : order.overdue ? 'purchase.overdue' : 'purchase.notOverdue')],
  ] as const
  return <Modal open={order !== undefined} title={t('purchase.detailTitle')} onClose={onClose} closeLabel={t('purchase.close')}>
    <dl className={css.details}>{fields.map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value || '— — —'}</dd></div>)}</dl>
  </Modal>
}
