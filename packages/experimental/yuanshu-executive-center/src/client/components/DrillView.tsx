/**
 * 专题下钻展示组件：采购、物资、质量、财务、人力、项目六个工作台入口。
 *
 * 纯展示组件；只提供跳转回调与说明，不复制其他工作台的实现。
 */
import type { ExecutivePanelId } from '../model.ts'
import type { DrillViewModel } from '../view-model.ts'
import { SectionCard } from './Primitives.tsx'
import css from '../executive.module.css'

/** 专题下钻组件属性。 */
export interface DrillViewProps {
  readonly model: DrillViewModel
  readonly onOpenWorkbench: (panelId: ExecutivePanelId, workbenchLabel: string) => void
}

/**
 * 渲染专题下钻卡片。
 * @param props - 下钻展示模型与工作台跳转回调。
 * @returns 专题下钻元素。
 */
export function DrillView({ model, onOpenWorkbench }: DrillViewProps) {
  return (
    <SectionCard title="专题下钻" note={model.note}>
      <div className={css.domainGrid}>
        {model.cards.map(card => (
          <article key={card.id} className={css.domainCard} aria-label={`${card.title}专题`}>
            <header className={css.domainHeader}>
              <h3 className={css.domainTitle}>{card.title}</h3>
              <span className={css.domainWorkbench}>{card.workbenchLabel}</span>
            </header>
            <p className={css.domainDescription}>{card.description}</p>
            <button
              type="button"
              className={css.actionButton}
              onClick={() => { onOpenWorkbench(card.panelId, card.workbenchLabel) }}
            >
              打开{card.workbenchLabel}
            </button>
          </article>
        ))}
      </div>
    </SectionCard>
  )
}
