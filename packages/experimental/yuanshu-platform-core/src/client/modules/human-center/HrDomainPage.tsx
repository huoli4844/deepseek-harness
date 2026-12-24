/** 人力业务域页面骨架：概览与明细两层组织，常用办理页面收进概览页的快捷入口。 */
import { useCallback, useState, type ReactNode, type Ref } from 'react'
import { ManagementTabs } from '../../shared/management/ManagementTabs.tsx'
import { HrLedgerNav } from './HrLedgerNav.tsx'
import { HrResourcePanel } from './HrResourcePanel.tsx'
import type { HrResourceGroup, HrResourceSchema } from './hr-resource-model.ts'
import css from './human-center.module.css'

/** 业务域页面分区：概览（含快捷办理页面）与明细台账；views 表示概览内打开某个快捷页面。 */
export type HrDomainSection = 'overview' | 'views' | 'ledger'

/** 业务域办理视图：专题看板、日历或清单。 */
export interface HrDomainView {
  readonly id: string
  readonly label: string
  readonly content: ReactNode
}

const SECTION_ITEMS: readonly { readonly id: HrDomainSection; readonly label: string }[] = [
  { id: 'overview', label: '概览' },
  { id: 'ledger', label: '明细' },
]

function isDomainSection(value: string): value is HrDomainSection {
  return value === 'overview' || value === 'views' || value === 'ledger'
}

/**
 * 渲染一个业务域的统一骨架。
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
  const changeSection = useCallback((value: string) => {
    if (isDomainSection(value)) onSectionChange(value)
  }, [onSectionChange])
  const openEmployeeProfile = useCallback(() => {
    changeView('view:employee-profile')
    onSectionChange('views')
  }, [changeView, onSectionChange])
  return <section className={css.hrDomainPage} aria-label={group.label}>
    <header className={css.hrDomainHeader}>
      <div className={css.hrDomainHeaderRow}>
        <div className={css.hrDomainHeading}>
          <h1>{group.label}</h1>
          <p>{group.description}</p>
        </div>
        {headerControls !== undefined && <div className={css.hrDomainHeaderControls}>{headerControls}</div>}
      </div>
    </header>
    <ManagementTabs label={`${group.label}页面分区`} value={section === 'ledger' ? 'ledger' : 'overview'} variant="segmented"
      onChange={changeSection} items={SECTION_ITEMS} />
    <div className={css.hrDomainContent} ref={contentScrollRef}>
      {section === 'overview' && <>
        {overview}
        {views.length > 0 && <nav className={css.hrQuickViews} aria-label={`${group.label}常用页面`}>
          <span>常用页面</span>
          {views.map(view => <button key={view.id} type="button" className={css.hrQuickViewButton}
            onClick={() => { changeView(view.id); onSectionChange('views') }}>{view.label}</button>)}
        </nav>}
      </>}
      {section === 'views' && (selectedView === undefined
        ? <p className={css.hrEmpty}>当前业务域暂无办理视图。</p>
        : <div className={css.hrViewPanel}>
          <div className={css.hrViewQuickBar}>
            <button type="button" className={css.hrAuxButton}
              onClick={() => { onSectionChange('overview') }}>返回概览</button>
            {views.length > 1 && <ManagementTabs label={`${group.label}办理视图`} value={selectedView.id}
              onChange={changeView} items={views.map(view => ({ id: view.id, label: view.label }))} />}
          </div>
          <div className={css.hrDomainView}>{selectedView.content}</div>
        </div>)}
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
