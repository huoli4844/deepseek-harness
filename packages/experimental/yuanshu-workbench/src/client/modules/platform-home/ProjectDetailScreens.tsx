/** 五个项目详情页的纯展示；只消费项目视图模型，不读取网络或凭据。 */
import type { WorkbenchT } from '../../app/page-api.ts'
import type { WorkbenchKey } from '../../core/locales/locales.ts'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import type { DetailTableRow, ProjectDetailView } from './project-detail-viewmodel.ts'
import { detailMissingKey, sortDetailRows } from './project-detail-viewmodel.ts'
import css from './project-detail.module.css'

type TableKey = Extract<WorkbenchKey, `prj.detail.${string}`>

const columns: Record<ProjectDetailTab, readonly TableKey[]> = {
  cost: ['prj.detail.costItem', 'prj.detail.budgetColumn', 'prj.detail.actualColumn', 'prj.detail.committedColumn', 'prj.detail.forecastColumn'],
  procurement: ['prj.detail.orderCode', 'prj.detail.orderContent', 'prj.detail.supplier', 'prj.detail.amount', 'prj.detail.deliveryDate', 'prj.detail.status'],
  progress: ['prj.detail.stage', 'prj.detail.planDate', 'prj.detail.owner', 'prj.detail.deliverables', 'prj.detail.status'],
  relations: ['prj.detail.person', 'prj.detail.role', 'prj.detail.organization', 'prj.detail.responsibility'],
  documents: ['prj.detail.documentName', 'prj.detail.documentType', 'prj.detail.status', 'prj.detail.updated'],
}

/** 格式化已知金额，缺失字段保留占位。 */
function amount(value: number | undefined): string { return value === undefined ? '— — —' : `¥${value.toLocaleString('zh-CN')}` }

/** 指标卡片组。 */
function Metrics({ t, values }: {
  readonly t: WorkbenchT
  readonly values: readonly { readonly label: WorkbenchKey; readonly value: string | undefined }[]
}) {
  return <div className={css.metrics}>{values.map(item => <div className={css.metric} key={item.label}>
    <small>{t(item.label)}</small><strong>{item.value ?? '— — —'}</strong>
    {item.value === undefined && <small>{t(detailMissingKey(item.label))} · {t('prj.detail.source')}</small>}
  </div>)}</div>
}

/** 允许点击表头排序的项目记录表。 */
function Records({ t, tab, rows, sortColumn, descending, onSort, widths, onResizeStart }: {
  readonly t: WorkbenchT
  readonly tab: ProjectDetailTab
  readonly rows: readonly DetailTableRow[]
  readonly sortColumn: number
  readonly descending: boolean
  readonly onSort: (column: number) => void
  readonly widths: readonly number[]
  readonly onResizeStart: (column: number, width: number, clientX: number) => void
}) {
  const emptyKey: TableKey = tab === 'procurement' ? 'prj.detail.emptyProcurement'
    : tab === 'progress' ? 'prj.detail.emptyProgress'
      : tab === 'relations' ? 'prj.detail.emptyRelations'
        : tab === 'documents' ? 'prj.detail.emptyDocuments' : 'prj.detail.empty'
  if (rows.length === 0) return <p className={css.empty}>{t(emptyKey)}</p>
  return <div className={css.tableScroll}><table className={css.table}
    style={{ width: widths.reduce((sum, width) => sum + width, 0) }}>
    <colgroup>{columns[tab].map((key, index) => <col key={key} style={{ width: widths[index] }} />)}</colgroup>
    <thead><tr>
      {columns[tab].map((key, index) => <th key={key} scope="col"
        aria-sort={sortColumn === index ? descending ? 'descending' : 'ascending' : undefined}>
        <button type="button" onClick={() => { onSort(index) }}>
          {t(key)}{sortColumn === index ? descending ? ' ↓' : ' ↑' : ''}</button>
        {index < columns[tab].length - 1 && <span className={css.resizeHandle} role="separator"
          aria-label={t('prj.detail.resizeColumn', { column: t(key) })} aria-orientation="vertical"
          onPointerDown={(event) => { event.preventDefault(); onResizeStart(index, widths[index] ?? 140, event.clientX) }} />}
      </th>)}
    </tr></thead><tbody>{sortDetailRows(rows, sortColumn, descending).map(row => <tr key={row.id}>
      {row.cells.map((cell, index) => <td key={index} title={cell.value === undefined ? undefined : String(cell.value)}>
        {cell.value ?? <span className={css.missing}>— — —<small>{t('prj.detail.pending')} · {t('prj.detail.source')}</small></span>}</td>)}
    </tr>)}</tbody></table></div>
}

/** 根据当前标签呈现与原型一致的指标、阶段和记录结构。 */
export function ProjectDetailScreens({ t, tab, view, sortColumn, descending, onSort, widths, onResizeStart }: {
  readonly t: WorkbenchT
  readonly tab: ProjectDetailTab
  readonly view: ProjectDetailView
  readonly sortColumn: number
  readonly descending: boolean
  readonly onSort: (column: number) => void
  readonly widths: readonly number[]
  readonly onResizeStart: (column: number, width: number, clientX: number) => void
}) {
  const rows = tab === 'cost' ? view.cost.rows : tab === 'procurement' ? view.procurement.rows
    : tab === 'progress' ? view.progress.rows : tab === 'relations' ? view.relations.rows : view.documents.rows
  const total = tab === 'procurement' ? view.procurement.total : tab === 'documents' ? view.documents.total : undefined
  const metrics = tab === 'cost' ? [
    { label: 'prj.detail.contract', value: view.cost.contract === undefined ? undefined : amount(view.cost.contract) },
    { label: 'prj.detail.budget', value: view.cost.budget === undefined ? undefined : amount(view.cost.budget) },
    { label: 'prj.detail.actual', value: view.cost.actual === undefined ? undefined : amount(view.cost.actual) },
    { label: 'prj.detail.margin', value: view.cost.margin === undefined ? undefined : amount(view.cost.margin) },
  ] as const : tab === 'procurement' ? [
    { label: 'prj.detail.budget', value: undefined },
    { label: 'prj.detail.purchaseCount', value: view.procurement.total === undefined ? undefined : String(view.procurement.total) },
    { label: 'prj.detail.inTransit', value: undefined },
    { label: 'prj.detail.savings', value: undefined },
  ] as const : tab === 'progress' ? [
    { label: 'prj.card.stage', value: view.progress.currentStageKey === undefined
      ? view.progress.currentStage : t(view.progress.currentStageKey) },
    { label: 'prj.card.progress', value: view.progress.progressPercent === undefined
      ? undefined : `${view.progress.progressPercent}%` },
    { label: 'prj.detail.milestoneCount', value: view.progress.total === undefined
      ? undefined : String(view.progress.total) },
  ] as const : tab === 'relations' ? [
    { label: 'prj.detail.satisfaction', value: undefined },
    { label: 'prj.detail.received', value: undefined },
    { label: 'prj.detail.receivable', value: undefined },
    { label: 'prj.detail.overdue', value: undefined },
  ] as const : [{ label: 'prj.detail.documentCount', value: total === undefined ? undefined : String(total) }] as const
  return <div className={css.page}>
    {total !== undefined && <div className={css.pageHeading}><span>{t('prj.detail.recordCount', { count: String(total) })}</span></div>}
    <Metrics t={t} values={metrics} />
    {tab === 'progress' && view.progress.stages.length > 0 && <ol className={css.stages}>
      {view.progress.stages.map((stage, index) => <li key={`${stage.name}-${index}`}>
        <small>{String(index + 1).padStart(2, '0')}</small><strong>{stage.name}</strong>
        <span>{stage.status || <span className={css.missing}>— — —<small>{t('prj.detail.pending')} · {t('prj.detail.source')}</small></span>}</span>
      </li>)}
    </ol>}
    <Records t={t} tab={tab} rows={rows} sortColumn={sortColumn} descending={descending} onSort={onSort}
      widths={widths} onResizeStart={onResizeStart} />
    {tab === 'relations' && <aside className={css.notice}><strong>{t('prj.detail.communication')}</strong><p>{t('prj.detail.noCommunication')}</p></aside>}
    {tab === 'documents' && <aside className={css.notice}><strong>{t('prj.detail.generation')}</strong>
      <p>{t('prj.detail.noGeneration')}</p>
      <div className={css.templates}>{([
        'prj.detail.templateInitiation', 'prj.detail.templateDesign', 'prj.detail.templatePurchase',
        'prj.detail.templateWeekly', 'prj.detail.templateAcceptance', 'prj.detail.templateClosure',
      ] as const).map(key => <div key={key}><span>{t(key)}</span><button type="button" disabled
        title={t('prj.detail.noGeneration')}>{t('prj.detail.generation')}</button></div>)}</div>
    </aside>}
  </div>
}
