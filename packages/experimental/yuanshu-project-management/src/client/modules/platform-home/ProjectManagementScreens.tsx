/** 项目概览和专题表的纯展示；不访问网络或管理业务状态。 */
import type { ReactNode } from 'react'
import { ArchiveTable } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { RecordPagination } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ManagementColumn, ManagementRow } from './project-management-model.ts'
import type { managementOverview } from './project-management-viewmodel.ts'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import css from './project-management.module.css'

/** 展示档案、经营指标和项目经理的后续关注入口。 */
export function ProjectOverviewScreen({ view, onTabChange, actions }: {
  readonly view: ReturnType<typeof managementOverview>
  readonly onTabChange: (tab: ProjectDetailTab) => void
  readonly actions?: ReactNode | undefined
}) {
  return <div className={css.overview}>
    {actions !== undefined && <div className={css.overviewActions}>{actions}</div>}
    <div className={css.metrics}>{view.metrics.map(item => <div key={item.label}>
      <span>{item.label}</span><strong>{item.value ?? '— — —'}</strong>
      {item.value === undefined && <small>明细暂未提供 · 项目档案</small>}
    </div>)}</div>
    <dl className={css.facts}>{view.facts.map(item => <div key={item.label}>
      <dt>{item.label}</dt><dd>{item.value ?? '— — —'}</dd>
    </div>)}</dl>
    <div className={css.columns}>
      <section className={css.section}><h3>目标与范围</h3>
        {view.description.map(item => <div key={item.label} className={css.description}>
          <strong>{item.label}</strong><p>{item.value ?? '暂未填写'}</p>
        </div>)}
      </section>
      <section className={css.section}><h3>执行关注</h3>
        <p>下一里程碑：{view.next === undefined
          ? '— — — 明细暂未提供 · 项目档案'
          : `${view.next.name}${view.next.planDate === undefined ? '' : ` · ${view.next.planDate}`}`}</p>
        <p>逾期里程碑：{view.overdue === undefined ? '— — — 明细暂未提供 · 项目档案' : view.overdue}</p>
        <div className={css.links}>
          <button type="button" onClick={() => { onTabChange('tasks') }}>检查任务与交付物</button>
          <button type="button" onClick={() => { onTabChange('governance') }}>检查风险与变更影响</button>
          <button type="button" onClick={() => { onTabChange('delivery') }}>跟踪交付与验收整改</button>
          <button type="button" onClick={() => { onTabChange('cost') }}>核对预算与实际成本</button>
        </div>
      </section>
    </div>
  </div>
}

/** 专题记录表：局部排序、完整值提示、列宽调整、关键词筛选和分页共用平台组件。 */
export function ProjectManagementTable({ columns, rows, total, loaded, page, pageCount, canGoNext,
  sortKey, descending, onSort, onPage, t, toolbar, actionsLabel, renderActions, notice,
  query, onQueryChange, filterHint, filterSummary, emptyText, emptyAction }: {
  readonly columns: readonly ManagementColumn[]
  readonly rows: readonly ManagementRow[]
  readonly total: number | undefined
  readonly loaded: number
  readonly page: number
  readonly pageCount: number | undefined
  readonly canGoNext: boolean
  readonly sortKey: string
  readonly descending: boolean
  readonly onSort: (key: string) => void
  readonly onPage: (page: number) => void
  readonly t: WorkbenchT
  /** 表格上方的资源级操作，例如新增里程碑或交付。 */
  readonly toolbar?: ReactNode | undefined
  /** 行级操作列标题；与 renderActions 同时传入时显示操作列。 */
  readonly actionsLabel?: string | undefined
  /** 为指定行渲染操作控件。 */
  readonly renderActions?: ((key: number | string) => ReactNode) | undefined
  /** 表格上方的办理说明或信息不完整提示。 */
  readonly notice?: string | undefined
  /** 当前筛选关键词；传入 onQueryChange 时展示筛选输入框。 */
  readonly query?: string | undefined
  /** 筛选关键词变化回调。 */
  readonly onQueryChange?: ((value: string) => void) | undefined
  /** 筛选范围说明。 */
  readonly filterHint?: string | undefined
  /** 筛选结果统计。 */
  readonly filterSummary?: string | undefined
  /** 空列表时的业务说明。 */
  readonly emptyText?: string | undefined
  /** 空列表时的补充操作，例如清除筛选。 */
  readonly emptyAction?: ReactNode | undefined
}) {
  const table = rows.length === 0
    ? <div className={css.empty}>
      <p>{emptyText ?? '暂无记录'}</p>
      {emptyAction}
    </div>
    : actionsLabel !== undefined && renderActions !== undefined
      ? <ArchiveTable columns={columns} rows={rows}
        sort={{ key: sortKey, direction: descending ? 'desc' : 'asc' }} onSort={onSort} stickyHeader
        actionsLabel={actionsLabel} renderActions={renderActions} />
      : <ArchiveTable columns={columns} rows={rows}
        sort={{ key: sortKey, direction: descending ? 'desc' : 'asc' }} onSort={onSort} stickyHeader />
  return <div className={css.records}>
    <div className={css.tableTools}>
      {onQueryChange !== undefined && <label className={css.tableSearch}>
        <span>筛选</span>
        <input type="search" aria-label="筛选当前记录" placeholder="输入关键词筛选当前记录"
          value={query ?? ''} onChange={(event) => { onQueryChange(event.target.value) }} />
      </label>}
      {filterSummary !== undefined && <span className={css.filterSummary}>{filterSummary}</span>}
      <span className={css.hint}>{filterHint ?? '表头排序仅作用于当前加载的数据。'}</span>
      {toolbar}
    </div>
    {notice !== undefined && <p className={css.noticeLine}>{notice}</p>}
    {table}
    <footer className={css.footer}><span>{total === undefined ? `已加载 ${loaded} 条` : `共 ${total} 条`}</span>
      <RecordPagination page={page} pageCount={pageCount} canGoNext={canGoNext} resource="record" t={t} onPage={onPage} />
    </footer>
  </div>
}
