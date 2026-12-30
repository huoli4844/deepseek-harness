/** 快捷办理：按项目经理每日动线进入我的任务、风险、门禁、里程碑、交付、变更与文档页签。 */
import { IconChecklistOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { PROJECT_QUICK_LINKS, type ProjectNavigationTarget } from './project-navigation.ts'
import type { PersonalCounts } from './project-workbench-model.ts'
import css from './project-workbench.module.css'

/**
 * 渲染快捷办理条；未提供跳转回调时禁用入口，避免出现无响应的按钮。
 * @param props - 跳转回调与我的事项各分组数量。
 * @returns 快捷办理区块。
 */
export function ProjectQuickLinks({ onNavigate, counts }: {
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
  readonly counts?: PersonalCounts | undefined
}) {
  return <section className={css.quickPanel} aria-label="快捷办理">
    <header className={css.quickHead}>
      <h2 className={css.cockpitPanelTitle}>
        <span className={css.cockpitPanelIcon} aria-hidden><IconChecklistOutlineRegular size={14} /></span>
        快捷办理
      </h2>
      <span>按每日办理顺序排列：任务、风险、门禁、里程碑、交付、变更与文档</span>
    </header>
    <div className={css.quickGrid}>
      {PROJECT_QUICK_LINKS.map((link) => {
        const count = link.countKey === undefined ? undefined : counts?.[link.countKey]
        return <button type="button" key={link.id} className={css.quickLink} title={link.hint}
          disabled={onNavigate === undefined} onClick={() => { onNavigate?.(link.target) }}>
          <span className={css.quickLabel}>
            <strong>{link.label}</strong>
            {count !== undefined && count !== '暂未提供' && <span className={css.quickCount}>{count}</span>}
          </span>
          <span aria-hidden>→</span>
        </button>
      })}
    </div>
  </section>
}
