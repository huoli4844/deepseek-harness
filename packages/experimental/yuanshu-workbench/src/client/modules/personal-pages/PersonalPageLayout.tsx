/** 个人页与发布预览共用的卡片布局；只呈现已选内容，外观继承系统，不请求数据或改变统计口径。 */
import type { ReactNode } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { PersonalWidget } from './model.ts'
import { WIDGET_LABELS } from './personal-widgets.tsx'
import css from './personal-page-layout.module.css'

/** 按员工确认的顺序排布，统计、明细表与人员概览占整行；窄屏自动单列。 */
export function PersonalPageLayout({ widgets, t, renderWidget }: {
  readonly widgets: readonly PersonalWidget[]
  readonly t: WorkbenchT
  readonly renderWidget: (widget: PersonalWidget) => ReactNode
}) {
  return <div className={css.grid}>{widgets.map((widget) => {
    const title = widget.title?.trim() || (widget.memberName
      ? `${t(WIDGET_LABELS[widget.type])} · ${widget.memberName}` : t(WIDGET_LABELS[widget.type]))
    const wide = widget.type !== 'data-query' || widget.view === 'stats' || (widget.view ?? 'table') === 'table'
    return <section key={widget.id} className={css.card} data-wide={wide} aria-label={title}>
      <h2 className={css.title}>{title}</h2>
      <div className={css.body}>{renderWidget(widget)}</div>
    </section>
  })}</div>
}
