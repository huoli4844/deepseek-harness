/** 项目经理快捷入口：按每日动线进入我的任务、风险、门禁、里程碑、交付、变更与文档页签。 */
import { PROJECT_QUICK_LINKS, type ProjectNavigationTarget } from './project-navigation.ts'
import type { PersonalCounts } from './project-workbench-model.ts'
import css from './project-workbench.module.css'

/**
 * 渲染项目经理快捷入口；未提供跳转回调时禁用入口，避免出现无响应的按钮。
 * @param props - 跳转回调与我的工作台各分组数量。
 * @returns 快捷入口区块。
 */
export function ProjectQuickLinks({ onNavigate, counts }: {
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
  readonly counts?: PersonalCounts | undefined
}) {
  return <section className={css.quickPanel} aria-label="项目经理快捷入口">
    <header className={css.quickHead}>
      <h2>项目经理快捷入口</h2>
      <span>按每日办理顺序排列：任务、风险、门禁、里程碑与交付</span>
    </header>
    <div className={css.quickGrid}>
      {PROJECT_QUICK_LINKS.map((link) => {
        const count = link.countKey === undefined ? undefined : counts?.[link.countKey]
        return <button type="button" key={link.id} className={css.quickLink}
          disabled={onNavigate === undefined} onClick={() => { onNavigate?.(link.target) }}>
          <span className={css.quickLabel}>
            <strong>{link.label}</strong>
            <small>{link.hint}</small>
          </span>
          <span className={css.quickMeta}>
            {count !== undefined && count !== '暂未提供' && <span className={css.quickCount}>{count}</span>}
            <span aria-hidden>→</span>
          </span>
        </button>
      })}
    </div>
  </section>
}
