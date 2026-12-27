/** 人力业务域页面骨架：概览、各办理视图与明细台账合并为一排二级导航，减少嵌套层级。 */
import { useCallback, useState, type ReactNode, type Ref } from 'react'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrLedgerNav } from './HrLedgerNav.tsx'
import { HrResourcePanel } from './HrResourcePanel.tsx'
import type { HrResourceGroup, HrResourceSchema } from './hr-resource-model.ts'
import css from './human-center.module.css'
import layout from './human-workbench-layout.module.css'

/** 业务域页面分区：概览、某个办理视图（views）或明细台账。 */
export type HrDomainSection = 'overview' | 'views' | 'ledger'

/** 业务域办理视图：专题看板、日历或清单。 */
export interface HrDomainView {
  readonly id: string
  readonly label: string
  readonly content: ReactNode
}

const OVERVIEW_ID = 'overview'
const LEDGER_ID = 'ledger'

function isDomainSection(value: string): value is HrDomainSection {
  return value === 'overview' || value === 'views' || value === 'ledger'
}

/**
 * 渲染一个业务域的统一骨架；概览、办理视图与明细共用同一排页签。
 * @param props - 业务域定义、当前分区、总览内容、办理视图、可选受控办理视图与单台账数据。
 * @returns 业务域页面。
 */
export function HrDomainPage({ group, section, onSectionChange, overview, views, resource, onResourceChange,
  schemaMap, onAskAssistant, ledgerKeyword, ledgerNonce, activeView: controlledView, onActiveViewChange,
  contentScrollRef, headerControls }: {
  readonly group: HrResourceGroup
  readonly section: HrDomainSection
  readonly onSectionChange: (value: string) => void
  readonly overview: ReactNode
  readonly views: readonly HrDomainView[]
  readonly resource: string
  readonly onResourceChange: (resource: string) => void
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly ledgerKeyword?: string | undefined
  readonly ledgerNonce?: number | undefined
  /** 由父容器控制的办理视图标识；缺省时由本组件内部维护。 */
  readonly activeView?: string | undefined
  readonly onActiveViewChange?: ((value: string) => void) | undefined
  /** 业务域内容滚动容器；用于恢复各一级视图的滚动位置。 */
  readonly contentScrollRef?: Ref<HTMLDivElement> | undefined
  /** 业务域级周期选择等头部控件。 */
  readonly headerControls?: ReactNode
}) {
  const [localView, setLocalView] = useState(views[0]?.id ?? '')
  const selectedView = views.find(view => view.id === (controlledView ?? localView)) ?? views[0]
  const changeView = useCallback((value: string) => {
    if (onActiveViewChange !== undefined) onActiveViewChange(value)
    else setLocalView(value)
  }, [onActiveViewChange])
  const hasOverview = overview !== undefined
  const activeNavId = section === 'overview'
    ? (hasOverview ? OVERVIEW_ID : selectedView?.id ?? LEDGER_ID)
    : section === 'ledger' ? LEDGER_ID : selectedView?.id ?? (hasOverview ? OVERVIEW_ID : LEDGER_ID)
  const changeNav = useCallback((value: string) => {
    const view = views.find(item => item.id === value)
    if (view !== undefined) {
      changeView(value)
      onSectionChange('views')
      return
    }
    if (isDomainSection(value) && value !== 'views') onSectionChange(value)
  }, [views, changeView, onSectionChange])
  const openEmployeeProfile = useCallback(() => {
    changeView('view:employee-profile')
    onSectionChange('views')
  }, [changeView, onSectionChange])
  const navItems = [
    ...(hasOverview ? [{ id: OVERVIEW_ID, label: '概览' }] : []),
    ...views.map(view => ({ id: view.id, label: view.label })),
    { id: LEDGER_ID, label: '明细' },
  ]
  const selectedContent = selectedView === undefined
    ? <p className={css.hrEmpty}>当前业务域暂无办理视图。</p>
    : <div className={css.hrDomainView}>{selectedView.content}</div>
  return <section className={css.hrDomainPage} aria-label={group.label}>
    <header className={layout.commandBar}>
      <div className={layout.commandMain}>
        <div className={layout.commandTitle}>
          <h1>{group.label}</h1>
        </div>
        <p className={layout.commandSummary}>{group.description}</p>
      </div>
      {headerControls !== undefined && <div className={`${layout.commandActions} ${css.hrDomainHeaderControls}`}>
        {headerControls}
      </div>}
    </header>
    <ManagementTabs label={`${group.label}页面分区`} value={activeNavId} variant="segmented"
      onChange={changeNav} items={navItems} />
    <div className={css.hrDomainContent} ref={contentScrollRef}>
      {section === 'overview' && (hasOverview ? overview : selectedContent)}
      {section === 'views' && selectedContent}
      {section === 'ledger' && <>
        <HrLedgerNav group={group} resource={resource} onResourceChange={onResourceChange} />
        <HrResourcePanel key={`${resource}:${ledgerNonce ?? 0}`} resources={group.resources} resource={resource}
          schema={schemaMap[resource]} onResourceChange={onResourceChange}
          onOpenView={views.some(view => view.id === 'view:employee-profile') ? openEmployeeProfile : undefined}
          onAskAssistant={onAskAssistant} hideTabs initialKeyword={ledgerKeyword} />
      </>}
    </div>
  </section>
}
