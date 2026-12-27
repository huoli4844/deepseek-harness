/** 人力工作台快捷入口展示：合并 HRBP 高频办理入口与单据台账数量入口。 */
import type { HrWorkbenchQuickLink } from './hr-workbench-viewmodel.ts'
import type { HumanOpsShortcut } from './home-ops-viewmodel.ts'
import type { HrTabId } from './hr-resource-model.ts'
import wbCss from './human-workbench.module.css'
import tiles from './human-workbench-tiles.module.css'

/**
 * 渲染快捷入口网格；按入口定义优先打开业务域办理视图，其次打开单据台账，并在同一区块展示单据台账数量。
 * @param props - 快捷入口定义、单据台账入口、台账打开回调与办理视图打开回调。
 * @returns 快捷入口区块。
 */
export function HrWorkbenchQuickLinks({ links, resources, onOpen, onOpenView }: {
  readonly links: readonly HrWorkbenchQuickLink[]
  readonly resources?: readonly HumanOpsShortcut[] | undefined
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenView?: ((tab: HrTabId, view: string, status?: string) => void) | undefined
}) {
  return <section className={wbCss.panel} aria-label="快捷入口">
    <header className={wbCss.panelHeader}>
      <div>
        <h2>快捷入口</h2>
        <span>HRBP 日常查看与办理入口，附单据台账数量</span>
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
    {resources !== undefined && resources.length > 0 && <div className={tiles.ledgerGroup}>
      <div className={tiles.ledgerHeader}>
        <strong>单据台账</strong>
        <span>进入各单据台账查看明细</span>
      </div>
      <div className={tiles.resourceCompactGrid}>
        {resources.map(resource => <button type="button" key={resource.id} className={tiles.resourceCompact}
          disabled={onOpen === undefined} title={`查看${resource.label}台账`}
          onClick={() => { onOpen?.(resource.tab, resource.resource) }}>
          <span>{resource.label}</span><strong>{resource.count}</strong>
        </button>)}
      </div>
    </div>}
  </section>
}
