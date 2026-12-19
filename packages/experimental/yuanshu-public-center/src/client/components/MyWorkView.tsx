/**
 * 我的工作展示组件：岗位范围提示、简报摘要、风险任务列表与详情、里程碑与快捷入口。
 *
 * 纯展示组件，只消费视图模型和注入回调；不请求数据，不复制其他工作台页面。
 */
import type { MyWorkPanelId } from '../my-work-model.ts'
import type { MyWorkItemFilter, MyWorkViewModel } from '../my-work-viewmodel.ts'
import { FieldCard, InfoField, SectionCard, SectionNotice, fieldValueText } from './Primitives.tsx'
import { MyWorkOverview } from './MyWorkOverview.tsx'
import css from '../public-center.module.css'

/** 我的工作展示组件属性。 */
export interface MyWorkViewProps {
  readonly model: MyWorkViewModel
  readonly onFilterChange: (filter: MyWorkItemFilter) => void
  readonly onSelectItem: (id: string) => void
  readonly onOpenWorkbench: (panelId: MyWorkPanelId, label: string) => void
}

const FILTER_ITEMS: readonly { readonly id: MyWorkItemFilter; readonly label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'risk', label: '风险' },
  { id: 'task', label: '任务' },
]

/** 渲染岗位与范围区块。 */
function ProfileSection({ model }: { readonly model: MyWorkViewModel['header'] }) {
  return (
    <SectionCard title="岗位与范围" note="来源：岗位档案；仅展示当前员工生效岗位与数据范围，范围缺失时不标记为全公司。">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="岗位与范围" />
        : (
          <div className={css.stackTight}>
            {model.roles.length === 0
              ? (
                <dl className={css.fieldList}>
                  <InfoField label="生效岗位" field={model.rolesPlaceholder} />
                </dl>
              )
              : (
                <ul className={css.roleList} aria-label="生效岗位与数据范围">
                  {model.roles.map(role => (
                    <li key={role.id} className={css.roleItem}>
                      <strong className={css.roleName}>{role.name}</strong>
                      <span className={css.roleScope}>{role.scope}</span>
                      <small className={css.source}>来源：{role.source}</small>
                    </li>
                  ))}
                </ul>
              )}
            <div className={css.metricGrid}>
              <FieldCard label="默认工作台" field={model.workbench} />
              <FieldCard label="租户" field={model.tenant} />
              <FieldCard label="可访问能力" field={model.capabilities} />
            </div>
          </div>
        )}
    </SectionCard>
  )
}

/** 渲染每日简报摘要区块。 */
function BriefingSection({ model }: { readonly model: MyWorkViewModel['briefing'] }) {
  return (
    <SectionCard title="每日简报" note="来源：岗位简报；仅展示宿主投影返回的指标行，缺失值保持占位。">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="每日简报" />
        : model.cards.length === 0
          ? (
            <dl className={css.fieldList}>
              <InfoField label="简报指标" field={model.placeholder} />
            </dl>
          )
          : (
            <div className={css.metricGrid}>
              {model.cards.map(card => <FieldCard key={card.id} label={card.title} field={card.field} />)}
            </div>
          )}
    </SectionCard>
  )
}

/** 渲染风险任务列表与选中详情。 */
function ItemsSection({
  model,
  onFilterChange,
  onSelectItem,
}: {
  readonly model: MyWorkViewModel['items']
  readonly onFilterChange: (filter: MyWorkItemFilter) => void
  readonly onSelectItem: (id: string) => void
}) {
  return (
    <SectionCard title="工作台风险与任务" note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="风险与任务" />
        : (
          <div className={css.stackTight}>
            <div className={css.filterBar} role="group" aria-label="按事项类型筛选">
              {FILTER_ITEMS.map((item) => {
                const count = item.id === 'all' ? model.total : item.id === 'risk' ? model.riskCount : model.taskCount
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={css.filterButton}
                    aria-pressed={model.filter === item.id}
                    onClick={() => { onFilterChange(item.id) }}
                  >
                    {item.label}（{count}）
                  </button>
                )
              })}
            </div>
            {model.total === 0
              ? (
                <dl className={css.fieldList}>
                  <InfoField label="风险与任务" field={model.placeholder} />
                </dl>
              )
              : model.filtered === 0
                ? <p className={css.hint}>{model.filterEmptyNote}</p>
                : (
                  <div className={css.itemsLayout}>
                    <ul className={css.list} aria-label="风险与任务列表">
                      {model.list.map(item => (
                        <li key={item.id}>
                          <button
                            type="button"
                            className={css.itemButton}
                            aria-pressed={model.selected?.id === item.id}
                            onClick={() => { onSelectItem(item.id) }}
                          >
                            <span className={css.itemHeader}>
                              <strong>{item.title}</strong>
                              <span className={css.tag}>{item.kindLabel}</span>
                            </span>
                            {item.meta !== '' && <span className={css.itemMeta}>{item.meta}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {model.selected !== undefined && (
                      <article className={css.detailCard} aria-label="风险任务详情">
                        <header className={css.itemHeader}>
                          <h3 className={css.detailTitle}>{model.selected.title}</h3>
                          <span className={css.tag}>{model.selected.kindLabel}</span>
                        </header>
                        <dl className={css.fieldList}>
                          {model.selected.fields.map(field => (
                            <InfoField key={field.id} label={field.label} field={field.field} />
                          ))}
                        </dl>
                        <p className={css.hint}>仅展示投影返回字段；处置、关闭或审批请前往对应来源工作台办理。</p>
                      </article>
                    )}
                  </div>
                )}
          </div>
        )}
    </SectionCard>
  )
}

/** 渲染近期里程碑区块。 */
function MilestonesSection({ model }: { readonly model: MyWorkViewModel['milestones'] }) {
  return (
    <SectionCard title="近期里程碑" note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="近期里程碑" />
        : model.rows.length === 0
          ? (
            <dl className={css.fieldList}>
              <InfoField label="近期里程碑" field={model.placeholder} />
            </dl>
          )
          : (
            <ul className={css.list}>
              {model.rows.map(row => (
                <li key={row.id} className={css.rowItem}>
                  <strong className={css.rowTitle}>{row.title}</strong>
                  <span className={css.rowDetail}>
                    {fieldValueText(row.detail)}
                    <small className={css.source}>来源：{row.detail.source}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
    </SectionCard>
  )
}

/** 渲染快捷入口卡片。 */
function QuickEntriesSection({
  entries,
  onOpenWorkbench,
}: {
  readonly entries: MyWorkViewModel['quickEntries']
  readonly onOpenWorkbench: (panelId: MyWorkPanelId, label: string) => void
}) {
  return (
    <SectionCard title="快捷入口" note="跳转到对应业务工作台；目标工作台未注册或未启用时在顶部显示说明。">
      <div className={css.quickGrid}>
        {entries.map(entry => (
          <article key={entry.id} className={css.quickCard}>
            <strong className={css.quickTitle}>{entry.label}</strong>
            <p className={css.quickDescription}>{entry.description}</p>
            <button
              type="button"
              className={css.actionButton}
              onClick={() => { onOpenWorkbench(entry.panelId, entry.label) }}
            >
              打开{entry.label}
            </button>
          </article>
        ))}
      </div>
    </SectionCard>
  )
}

/**
 * 渲染我的工作页面。
 * @param props - 视图模型、筛选与选中回调、工作台跳转回调。
 * @returns 我的工作页面元素。
 */
export function MyWorkView({ model, onFilterChange, onSelectItem, onOpenWorkbench }: MyWorkViewProps) {
  return (
    <div className={css.myWorkDash}>
      <MyWorkOverview model={model} />
      <div className={css.myWorkGrid}>
        <ItemsSection model={model.items} onFilterChange={onFilterChange} onSelectItem={onSelectItem} />
        <div className={css.myWorkSide}>
          <BriefingSection model={model.briefing} />
          <MilestonesSection model={model.milestones} />
        </div>
      </div>
      <div className={css.myWorkBottom}>
        <ProfileSection model={model.header} />
        <QuickEntriesSection entries={model.quickEntries} onOpenWorkbench={onOpenWorkbench} />
      </div>
    </div>
  )
}
