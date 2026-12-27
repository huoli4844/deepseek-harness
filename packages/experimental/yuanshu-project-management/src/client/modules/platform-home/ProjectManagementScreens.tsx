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
export function ProjectOverviewScreen({ view, onTabChange }: {
  readonly view: ReturnType<typeof managementOverview>
  readonly onTabChange: (tab: ProjectDetailTab) => void
}) {
  return <div className={css.overview}>
    <div className={css.metrics}>{view.metrics.map(item => <div key={item.label}>
      <span>{item.label}</span><strong>{item.value ?? '— — —'}</strong>
      {item.value === undefined && <small>待提供数据</small>}
    </div>)}</div>
    <dl className={css.facts}>{view.facts.map(item => <div key={item.label}>
      <dt>{item.label}</dt><dd>{item.value ?? '— — —（待提供）'}</dd>
    </div>)}</dl>
    <div className={css.columns}>
      <section className={css.section}><h3>目标与范围</h3>
        {view.description.map(item => <div key={item.label} className={css.description}>
          <strong>{item.label}</strong><p>{item.value ?? '暂未填写'}</p>
        </div>)}
      </section>
      <section className={css.section}><h3>执行关注</h3>
        <p>下一里程碑：{view.next?.name ?? '待提供'}{view.next?.planDate ? ` · ${view.next.planDate}` : ''}</p>
        <p>逾期里程碑：{view.overdue ?? '— — —（待提供）'}</p>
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

/** 专题记录表：局部排序、完整值提示、列宽调整和分页共用平台组件。 */
export function ProjectManagementTable({ columns, rows, total, loaded, page, pageCount, canGoNext,
  sortKey, descending, onSort, onPage, t, toolbar, actionsLabel, renderActions, notice }: {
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
  /** 表格上方的字段边界提示。 */
  readonly notice?: string | undefined
}) {
  return <div className={css.records}>
    <div className={css.tableTools}>
      <span className={css.hint}>表头排序仅作用于当前加载的数据。</span>
      {toolbar}
    </div>
    {notice !== undefined && <p className={css.noticeLine}>{notice}</p>}
    {rows.length === 0 ? <p className={css.empty}>暂无记录</p>
      : actionsLabel !== undefined && renderActions !== undefined
        ? <ArchiveTable columns={columns} rows={rows}
          sort={{ key: sortKey, direction: descending ? 'desc' : 'asc' }} onSort={onSort} stickyHeader
          actionsLabel={actionsLabel} renderActions={renderActions} />
        : <ArchiveTable columns={columns} rows={rows}
          sort={{ key: sortKey, direction: descending ? 'desc' : 'asc' }} onSort={onSort} stickyHeader />}
    <footer className={css.footer}><span>{total === undefined ? `已加载 ${loaded} 条，总数待提供` : `共 ${total} 条`}</span>
      <RecordPagination page={page} pageCount={pageCount} canGoNext={canGoNext} resource="record" t={t} onPage={onPage} />
    </footer>
  </div>
}
