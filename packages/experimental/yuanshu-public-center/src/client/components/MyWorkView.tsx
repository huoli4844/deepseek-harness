/**
 * 我的工作展示组件：岗位范围提示、简报摘要、风险任务列表与详情、里程碑与快捷入口。
 *
 * 纯展示组件，只消费视图模型和注入回调；不请求数据，不复制其他工作台页面。
 */
import type { MyWorkPanelId } from '../my-work-model.ts'
import type { MyWorkItemFilter, MyWorkReportModel, MyWorkRowsModel, MyWorkViewModel } from '../my-work-viewmodel.ts'
import { FieldCard, InfoField, SectionCard, SectionNotice, fieldValueText } from './Primitives.tsx'
import { MyWorkOverview } from './MyWorkOverview.tsx'
import css from '../public-center.module.css'

/** 我的工作概览展示组件属性。 */
export interface MyWorkViewProps {
  readonly model: MyWorkViewModel
  readonly onOpenWorkbench: (panelId: MyWorkPanelId, label: string) => void
  readonly onOpenItems?: ((filter: MyWorkItemFilter, selectedItemId?: string) => void) | undefined
}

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
            {model.capabilityItems.length > 0 && (
              <ul className={css.permissionList} aria-label="可访问能力列表">
                {model.capabilityItems.map(item => <li key={item} className={css.permissionTag}>{item}</li>)}
              </ul>
            )}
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

/** 渲染通用工作台投影行列表，用于待我决策、岗位工作方法等独立来源。 */
function RowsSection({ title, model }: { readonly title: string; readonly model: MyWorkRowsModel }) {
  return (
    <SectionCard title={title} note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what={title} />
        : model.rows.length === 0
          ? (
            <dl className={css.fieldList}>
              <InfoField label={title} field={model.placeholder} />
            </dl>
          )
          : (
            <ul className={css.list} aria-label={`${title}列表`}>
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

/** 渲染我的日报或我的周报摘要卡片。 */
function ReportCard({ model }: { readonly model: MyWorkReportModel }) {
  return (
    <SectionCard title={model.title} note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what={model.title} />
        : (
          <div className={css.stackTight}>
            <div className={css.reportMeta}>
              <span className={css.reportPeriod}>{model.period}</span>
              {model.status !== undefined && (
                <span className={css.reportStatus} data-status={model.statusTone}>{model.status}</span>
              )}
              {model.submittedAt !== undefined && (
                <span className={css.reportTime}>提交时间：{model.submittedAt}</span>
              )}
            </div>
            {model.emptyText !== undefined
              ? <p className={css.hint}>{model.emptyText}</p>
              : (
                <div className={css.reportSections}>
                  {model.sections.map(section => (
                    <div key={section.label} className={css.reportSection}>
                      <span className={css.reportSectionLabel}>{section.label}</span>
                      <p className={css.reportSectionText}>{section.text}</p>
                    </div>
                  ))}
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

/** 渲染首页优先事项列表，点击事项进入工作台事项详情。 */
function PriorityItemsSection({ model, onOpenItems }: {
  readonly model: MyWorkViewModel['items']
  readonly onOpenItems?: ((filter: MyWorkItemFilter, selectedItemId?: string) => void) | undefined
}) {
  const focus = [...model.list]
    .sort((first, second) => Number(second.kind === 'risk') - Number(first.kind === 'risk'))
    .slice(0, 5)
  return (
    <SectionCard title="工作台事项" note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="工作台事项" />
        : focus.length === 0
          ? (
            <dl className={css.fieldList}>
              <InfoField label="工作台事项" field={model.placeholder} />
            </dl>
          )
          : (
            <>
              <ul className={css.list} aria-label="工作台事项列表">
                {focus.map((item) => {
                  const content = <>
                    <div className={css.itemHeader}>
                      <strong>{item.title}</strong>
                      <span className={css.tag} data-kind={item.kind}>{item.kindLabel}</span>
                    </div>
                    {item.meta !== '' && <span className={css.itemMeta}>{item.meta}</span>}
                  </>
                  return (
                    <li key={item.id}>
                      {onOpenItems === undefined
                        ? <div className={css.rowItem}>{content}</div>
                        : (
                          <button type="button" className={`${css.rowItem} ${css.focusItem}`}
                            onClick={() => { onOpenItems('all', item.id) }}>
                            {content}
                          </button>
                        )}
                    </li>
                  )
                })}
              </ul>
              {onOpenItems !== undefined && (
                <div className={css.sectionActions}>
                  <button type="button" className={css.actionButton}
                    onClick={() => { onOpenItems('all') }}>
                    查看全部工作事项（{model.total}）
                  </button>
                </div>
              )}
            </>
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
          <button key={entry.id} type="button" className={css.quickCard}
            aria-label={`打开${entry.label}`}
            onClick={() => { onOpenWorkbench(entry.panelId, entry.label) }}>
            <strong className={css.quickTitle}>{entry.label}</strong>
            <span className={css.quickDescription}>{entry.description}</span>
          </button>
        ))}
      </div>
    </SectionCard>
  )
}

/**
 * 渲染我的工作概览。
 * @param props - 视图模型与工作台跳转回调。
 * @returns 我的工作概览元素。
 */
export function MyWorkView({ model, onOpenWorkbench, onOpenItems }: MyWorkViewProps) {
  return (
    <div className={css.myWorkDash}>
      <MyWorkOverview model={model} onOpenItems={onOpenItems} />
      <div className={css.myWorkReports}>
        <ReportCard model={model.dailyReport} />
        <ReportCard model={model.weeklyReport} />
      </div>
      <div className={css.myWorkGrid}>
        <RowsSection title="待我决策" model={model.decisions} />
        <div className={css.myWorkSide}>
          <BriefingSection model={model.briefing} />
          <MilestonesSection model={model.milestones} />
        </div>
      </div>
      <div className={css.myWorkBottom}>
        <div className={css.myWorkColumn}>
          <PriorityItemsSection model={model.items} onOpenItems={onOpenItems} />
          <RowsSection title="岗位工作方法" model={model.workflows} />
        </div>
        <ProfileSection model={model.header} />
      </div>
      <QuickEntriesSection entries={model.quickEntries} onOpenWorkbench={onOpenWorkbench} />
    </div>
  )
}
