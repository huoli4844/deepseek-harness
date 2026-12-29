/** 财务工作台快捷办理：展示待登记付款与新增发票等真实可用动作，不直接执行写入或加载数据。 */
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceQuickAction, FinanceQuickFilter } from './finance-quick-model.ts'
import css from './finance-center.module.css'

/** 渲染快捷办理卡片；动作与筛选回调由容器提供，缺失时不渲染对应按钮。 */
export function FinanceQuickActions({ actions, onRequestWrite, onFilter }: {
  readonly actions: readonly FinanceQuickAction[]
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
  readonly onFilter?: ((target: FinanceQuickFilter) => void) | undefined
}) {
  if (actions.length === 0) return null
  return <section className={css.quickActions} aria-label="快捷办理">
    <header className={css.quickHeader}>
      <h2>快捷办理</h2>
      <span>仅展示当前账号可执行的合规动作；提交前需二次确认并显示回执</span>
    </header>
    <div className={css.quickGrid}>
      {actions.map((item) => {
        const action = item.action
        const filter = item.filter
        return <article key={item.key} className={css.quickCard} data-ready={action !== undefined ? 'true' : undefined}>
          <div className={css.quickMain}>
            <strong>{item.label}</strong>
            {item.value !== undefined && <span className={css.quickValue}>{item.value}</span>}
            <small>{item.detail}</small>
          </div>
          {(action !== undefined && item.actionLabel !== undefined && onRequestWrite !== undefined)
            || (filter !== undefined && item.filterLabel !== undefined && onFilter !== undefined)
            ? <div className={css.quickButtons}>
              {action !== undefined && item.actionLabel !== undefined && onRequestWrite !== undefined &&
                <button type="button" className={css.quickAction} onClick={() => { onRequestWrite(action) }}>
                  {item.actionLabel}
                </button>}
              {filter !== undefined && item.filterLabel !== undefined && onFilter !== undefined &&
                <button type="button" className={css.quickLink} onClick={() => { onFilter(filter) }}>
                  {item.filterLabel}
                </button>}
            </div> : null}
        </article>
      })}
    </div>
  </section>
}
