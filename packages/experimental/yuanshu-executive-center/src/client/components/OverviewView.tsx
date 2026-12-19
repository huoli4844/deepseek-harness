/**
 * 经营总览展示组件：业务域总览、业务流程计数说明与经营分析汇总。
 *
 * 纯展示组件；跳转通过注入回调交给容器处理，不复制其他工作台实现。
 */
import type { ExecutivePanelId } from '../model.ts'
import type { OverviewModel } from '../view-model.ts'
import { FieldCard, MetricCard, SectionCard, SectionNotice } from './Primitives.tsx'
import { SalesMonthsSection } from './SalesMonthsSection.tsx'
import css from '../executive.module.css'

/** 经营总览组件属性。 */
export interface OverviewViewProps {
  readonly model: OverviewModel
  readonly onOpenWorkbench: (panelId: ExecutivePanelId, workbenchLabel: string) => void
}

/**
 * 渲染经营总览。
 * @param props - 经营总览展示模型与工作台跳转回调。
 * @returns 经营总览元素。
 */
export function OverviewView({ model, onOpenWorkbench }: OverviewViewProps) {
  return (
    <div className={css.stack}>
      <SectionCard title="业务域总览" note="只读汇总；点击按钮打开对应业务工作台，跳转后按该工作台权限展示。">
        <div className={css.domainGrid}>
          {model.domains.map(domain => (
            <article key={domain.id} className={css.domainCard} aria-label={`${domain.title}业务域`}>
              <header className={css.domainHeader}>
                <h3 className={css.domainTitle}>{domain.title}</h3>
                <span className={css.domainWorkbench}>{domain.workbenchLabel}</span>
              </header>
              <p className={css.domainDescription}>{domain.description}</p>
              {domain.state !== 'ready'
                ? <SectionNotice state={domain.state} what={`${domain.title}指标`} />
                : (
                  <div className={css.metricGrid}>
                    {domain.metrics.map(metric => <MetricCard key={metric.id} metric={metric} />)}
                  </div>
                )}
              <p className={css.hint}>{domain.note}</p>
              <button
                type="button"
                className={css.actionButton}
                onClick={() => { onOpenWorkbench(domain.panelId, domain.workbenchLabel) }}
              >
                打开{domain.workbenchLabel}
              </button>
            </article>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="业务流程计数" note="业务流程计数当前没有宿主同源代理或字段契约，不伪造数量。">
        <FieldCard label="业务流程计数" field={model.flowPlaceholder} />
        <p className={css.hint}>{model.flowNote}</p>
      </SectionCard>
      <SectionCard title="经营分析汇总" note={model.operatingNote}>
        {model.operatingState !== 'ready'
          ? <SectionNotice state={model.operatingState} what="经营分析汇总" />
          : (
            <div className={css.metricGrid}>
              {model.operatingExtras.map(metric => <MetricCard key={metric.id} metric={metric} />)}
            </div>
          )}
      </SectionCard>
      <SalesMonthsSection model={model.salesMonths} />
    </div>
  )
}
