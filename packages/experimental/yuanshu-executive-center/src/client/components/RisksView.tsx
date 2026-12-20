/**
 * 风险与协同展示组件：跨模块风险、关联任务、待决策事项与待审批说明。
 *
 * 纯展示组件；跨模块数据复用风险与决策投影，未接入的审批能力只展示说明。
 */
import type { RiskSubTabId } from '../model.ts'
import type { RiskItemModel, RisksViewModel } from '../view-model.ts'
import { DecisionQueue } from './DecisionQueue.tsx'
import { FieldCard, SectionCard, SectionNotice, TabBar } from './Primitives.tsx'
import css from '../executive.module.css'

/** 风险与协同组件属性。 */
export interface RisksViewProps {
  readonly model: RisksViewModel
  readonly activeTab: RiskSubTabId
  readonly onSelectTab: (tab: RiskSubTabId) => void
  readonly onDecisionQueryChange: (query: string) => void
  readonly onSelectDecision: (id: string) => void
}

/** 渲染风险或任务列表。 */
function RiskList({ items }: { readonly items: readonly RiskItemModel[] }) {
  return (
    <ul className={css.riskList}>
      {items.map(item => (
        <li key={item.id} className={css.riskItem}>
          <strong>{item.title}</strong>
          {item.meta.length > 0 && (
            <dl className={css.metaList}>
              {item.meta.map(entry => (
                <div key={entry.label} className={css.metaRow}>
                  <dt>{entry.label}</dt>
                  <dd>{entry.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ul>
  )
}

/** 渲染跨模块风险子页签。 */
function CrossModulePanel({ model }: { readonly model: RisksViewModel }) {
  return (
    <div className={css.stack}>
      <SectionCard title="跨模块风险" note="来源：工作台风险投影；仅展示宿主返回的结构化字段。">
        {model.crossState !== 'ready'
          ? <SectionNotice state={model.crossState} what="跨模块风险" />
          : model.risks.length === 0
            ? <FieldCard label="跨模块风险" field={model.risksPlaceholder} />
            : <RiskList items={model.risks} />}
      </SectionCard>
      <SectionCard title="关联任务" note="来源：工作台风险与任务投影；仅展示宿主返回的结构化字段。">
        {model.crossState !== 'ready'
          ? <SectionNotice state={model.crossState} what="关联任务" />
          : model.tasks.length === 0
            ? <FieldCard label="关联任务" field={model.tasksPlaceholder} />
            : <RiskList items={model.tasks} />}
      </SectionCard>
    </div>
  )
}

/**
 * 渲染风险与协同页签。
 * @param props - 风险展示模型、当前子页签与回调。
 * @returns 风险与协同元素。
 */
export function RisksView({ model, activeTab, onSelectTab, onDecisionQueryChange, onSelectDecision }: RisksViewProps) {
  return (
    <div className={css.stack}>
      <TabBar
        ariaLabel="风险与协同视图"
        active={activeTab}
        onChange={onSelectTab}
        items={[
          { id: 'risks', label: '跨模块风险' },
          { id: 'decisions', label: '待决策事项' },
          { id: 'approvals', label: '待审批任务' },
        ]}
      />
      {activeTab === 'risks' && <CrossModulePanel model={model} />}
      {activeTab === 'decisions' && (
        <SectionCard title="待决策事项" note="来源：岗位决策队列（优先级投影）。">
          <DecisionQueue
            model={model.decisions}
            onQueryChange={onDecisionQueryChange}
            onSelect={onSelectDecision}
          />
        </SectionCard>
      )}
      {activeTab === 'approvals' && (
        <SectionCard title="待审批任务">
          {model.approvalsState !== 'ready'
            ? <SectionNotice state={model.approvalsState} what="待审批任务" />
            : model.approvals.length === 0
              ? <p className={css.hint}>当前没有待审批任务。</p>
              : <RiskList items={model.approvals} />}
          <p className={css.hint}>{model.approvalsNote}</p>
        </SectionCard>
      )}
    </div>
  )
}
