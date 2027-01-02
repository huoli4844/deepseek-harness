/**
 * 我的工作展示组件：组织问候头部、待办摘要、决策、工作记录、简报与里程碑。
 *
 * 纯展示组件，只消费视图模型和注入回调；不请求数据，不复制其他工作台页面。
 */
import { useCallback } from 'react'
import type { MyWorkContributionEntry } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkPanelId } from '../my-work-model.ts'
import type { MyWorkViewModel } from '../my-work-viewmodel.ts'
import type { MyWorkContributionLoader } from '../my-work-contribution-loader.ts'
import { MyWorkContributionList } from './MyWorkContributionHost.tsx'
import { MyWorkOverview } from './MyWorkOverview.tsx'
import { MyWorkTodoSummary } from './MyWorkTodoSummary.tsx'
import { BriefingSection, DecisionSection, MilestonesSection, ReportsSection } from './MyWorkSections.tsx'
import css from '../public-center.module.css'

/** 我的工作概览展示组件属性。 */
export interface MyWorkViewProps {
  readonly model: MyWorkViewModel
  readonly contributions?: readonly MyWorkContributionEntry[] | undefined
  readonly contributionLoader: MyWorkContributionLoader
  readonly onRefresh?: (() => void) | undefined
  readonly onOpenPanel?: ((panelId: string) => boolean) | undefined
  readonly onOpenWorkbench: (panelId: MyWorkPanelId, label: string) => void
  readonly onOpenTodoList: () => void
  /** 经营工作台未启用时隐藏简报、决策与里程碑区块。 */
  readonly showExecutiveSections?: boolean | undefined
  /** 项目工作台与经营工作台均未启用时隐藏可访问项目数量。 */
  readonly showProjectTotal?: boolean | undefined
}

/**
 * 渲染我的工作概览。
 * @param props - 视图模型、工作台跳转回调与工作台区块可见性。
 * @returns 我的工作概览元素。
 */
export function MyWorkView({
  model,
  contributions = [],
  contributionLoader,
  onRefresh,
  onOpenPanel,
  onOpenWorkbench,
  onOpenTodoList,
  showExecutiveSections = true,
  showProjectTotal = true,
}: MyWorkViewProps) {
  const refresh = onRefresh ?? noopRefresh
  const openPanel = onOpenPanel ?? noopOpenPanel
  const openExecutive = useCallback(() => {
    onOpenWorkbench('yuanshu-executive-center', '经营工作台')
  }, [onOpenWorkbench])
  const itemContributions = contributions.filter(item => item.items !== undefined)
  const customContributions = contributions.filter(item => item.items === undefined)
  const sideContributions = customContributions.filter(item => item.placement === 'side')
  const showSide = showExecutiveSections || sideContributions.length > 0
  return (
    <div className={css.myWorkDash}>
      <MyWorkOverview model={model} showProjectTotal={showProjectTotal}
        showExecutiveSections={showExecutiveSections} />
      <div className={showSide ? css.myWorkLayout : `${css.myWorkLayout} ${css.myWorkLayoutSingle}`}>
        <div className={css.myWorkMain}>
          {itemContributions.length > 0 && (
            <MyWorkTodoSummary contributions={itemContributions} contributionLoader={contributionLoader}
              openPanel={openPanel} onOpenTodoList={onOpenTodoList} />
          )}
          {showExecutiveSections && (
            <DecisionSection model={model.decisions} onOpenMore={openExecutive} />
          )}
          <ReportsSection model={model} />
          <MyWorkContributionList contributions={customContributions.filter(item => item.placement === 'main')}
            contributionLoader={contributionLoader} refresh={refresh} openPanel={openPanel} />
        </div>
        {showSide && (
          <aside className={css.myWorkSide}>
            {showExecutiveSections && <BriefingSection model={model.briefing} />}
            {showExecutiveSections && <MilestonesSection model={model.milestones} />}
            <MyWorkContributionList contributions={sideContributions}
              contributionLoader={contributionLoader} refresh={refresh} openPanel={openPanel} />
          </aside>
        )}
      </div>
      <MyWorkContributionList contributions={customContributions.filter(item => item.placement === 'bottom')}
        contributionLoader={contributionLoader} refresh={refresh} openPanel={openPanel} />
    </div>
  )
}

/** 未提供刷新回调时的空操作。 */
function noopRefresh(): void {}

/** 未提供主面板跳转能力时返回失败。 */
function noopOpenPanel(): boolean {
  return false
}
