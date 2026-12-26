/** 人力工作台快捷入口展示：按原型列出 HRBP 高频发起与办理动作。 */
import type { HrWorkbenchQuickLink } from './hr-workbench-viewmodel.ts'
import type { HrTabId } from './hr-resource-model.ts'
import wbCss from './human-workbench.module.css'
import tiles from './human-workbench-tiles.module.css'

/**
 * 渲染快捷入口网格；按入口定义优先打开业务域办理视图，其次打开单据台账。
 * @param props - 快捷入口定义、台账打开回调与办理视图打开回调。
 * @returns 快捷入口区块。
 */
export function HrWorkbenchQuickLinks({ links, onOpen, onOpenView }: {
  readonly links: readonly HrWorkbenchQuickLink[]
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenView?: ((tab: HrTabId, view: string, status?: string) => void) | undefined
}) {
  return <section className={wbCss.panel} aria-label="快捷入口">
    <header className={wbCss.panelHeader}>
      <div>
        <h2>快捷入口</h2>
        <span>HRBP 日常发起与办理动作</span>
      </div>
    </header>
    <div className={tiles.shortcutGrid}>
      {links.map((link) => {
        const available = link.view !== undefined ? onOpenView !== undefined : link.resource !== undefined && onOpen !== undefined
        return <button type="button" key={link.id} className={tiles.shortcut} disabled={!available}
          title={link.hint}
          onClick={() => {
            if (link.view !== undefined) onOpenView?.(link.tab, link.view)
            else if (link.resource !== undefined) onOpen?.(link.tab, link.resource)
          }}>
          <span className={tiles.shortcutLabel}>
            <strong>{link.label}</strong>
            <small>{link.hint}</small>
          </span>
          <span className={tiles.shortcutArrow} aria-hidden>→</span>
        </button>
      })}
    </div>
  </section>
}
