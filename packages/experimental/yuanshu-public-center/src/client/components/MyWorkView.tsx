/**
 * 我的工作展示组件：组织问候头部、决策、工作记录、插件贡献区块、简报、里程碑与快捷入口。
 *
 * 纯展示组件，只消费视图模型和注入回调；不请求数据，不复制其他工作台页面。
 */
import type { MyWorkContributionEntry } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkPanelId } from '../my-work-model.ts'
import type { MyWorkViewModel } from '../my-work-viewmodel.ts'
import { SectionCard } from './Primitives.tsx'
import { MyWorkContributionList } from './MyWorkContributionHost.tsx'
import { MyWorkOverview } from './MyWorkOverview.tsx'
import {
  BriefingSection,
  DecisionSection,
  MilestonesSection,
  ProfileSection,
  ReportsSection,
} from './MyWorkSections.tsx'
import css from '../public-center.module.css'

/** 我的工作概览展示组件属性。 */
export interface MyWorkViewProps {
  readonly model: MyWorkViewModel
  readonly contributions?: readonly MyWorkContributionEntry[] | undefined
  readonly onRefresh?: (() => void) | undefined
  readonly onOpenPanel?: ((panelId: string) => boolean) | undefined
  readonly onOpenWorkbench: (panelId: MyWorkPanelId, label: string) => void
}

/** 渲染快捷入口卡片。 */
function QuickEntriesSection({
  entries,
  onOpenWorkbench,
}: {
  readonly entries: MyWorkViewModel['quickEntries']
  readonly onOpenWorkbench: (panelId: MyWorkPanelId, label: string) => void
}) {
  return (
    <SectionCard title="快捷入口">
      <div className={css.quickGrid}>
        {entries.map(entry => (
          <button key={entry.id} type="button" className={css.quickCard}
            aria-label={`打开${entry.label}`}
            onClick={() => { onOpenWorkbench(entry.panelId, entry.label) }}>
            <strong className={css.quickTitle}>{entry.label}</strong>
            <span className={css.quickDescription}>{entry.description}</span>
          </button>
        ))}
      </div>
    </SectionCard>
  )
}

/**
 * 渲染我的工作概览。
 * @param props - 视图模型与工作台跳转回调。
 * @returns 我的工作概览元素。
 */
export function MyWorkView({ model, contributions = [], onRefresh, onOpenPanel, onOpenWorkbench }: MyWorkViewProps) {
  const refresh = onRefresh ?? noopRefresh
  const openPanel = onOpenPanel ?? noopOpenPanel
  return (
    <div className={css.myWorkDash}>
      <MyWorkOverview model={model} />
      <div className={css.myWorkLayout}>
        <div className={css.myWorkMain}>
          <DecisionSection model={model.decisions} />
          <ReportsSection model={model} />
          <MyWorkContributionList contributions={contributions.filter(item => item.placement === 'main')}
            refresh={refresh} openPanel={openPanel} />
        </div>
        <aside className={css.myWorkSide}>
          <BriefingSection model={model.briefing} />
          <MilestonesSection model={model.milestones} />
          <ProfileSection model={model.header} />
          <MyWorkContributionList contributions={contributions.filter(item => item.placement === 'side')}
            refresh={refresh} openPanel={openPanel} />
        </aside>
      </div>
      <MyWorkContributionList contributions={contributions.filter(item => item.placement === 'bottom')}
        refresh={refresh} openPanel={openPanel} />
      <QuickEntriesSection entries={model.quickEntries} onOpenWorkbench={onOpenWorkbench} />
    </div>
  )
}

/** 未提供刷新回调时的空操作。 */
function noopRefresh(): void {}

/** 未提供主面板跳转能力时返回失败。 */
function noopOpenPanel(): boolean {
  return false
}
