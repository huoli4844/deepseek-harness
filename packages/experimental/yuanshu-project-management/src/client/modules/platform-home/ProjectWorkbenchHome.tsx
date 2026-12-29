/** 项目管理工作台首页页签：在「我的工作台」「项目分析」与「业务流程」之间切换并转发下钻。 */
import { useCallback } from 'react'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectHome } from './project-home-model.ts'
import type { HomeView } from './project-workbench-model.ts'
import type { ProjectNavigationTarget } from './project-navigation.ts'
import { ProjectPortfolioOverview } from './ProjectPortfolioOverview.tsx'
import { ProjectPersonalWorkbench } from './ProjectPersonalWorkbench.tsx'
import { ProjectAnalysisView } from './ProjectAnalysisView.tsx'
import css from './project-workbench.module.css'

const VIEWS = [
  { id: 'mine', label: '我的工作台' },
  { id: 'analysis', label: '项目分析' },
  { id: 'flow', label: '业务流程' },
] as const

/**
 * 渲染项目管理首页子页签。
 * @param props - 本地化函数、工作台首页数据、当前视图、视图切换、页签下钻与项目助手回调。
 * @returns 我的工作台、项目分析或业务流程视图。
 */
export function ProjectWorkbenchHome({ t, home, view, onViewChange, onAskAssistant, onNavigate }: {
  readonly t: WorkbenchT
  readonly home: ProjectHome
  readonly view: HomeView
  readonly onViewChange: (view: HomeView) => void
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
}) {
  const changeView = useCallback((value: string) => {
    if (value === 'mine' || value === 'analysis' || value === 'flow') onViewChange(value)
  }, [onViewChange])
  const openAnalysis = useCallback(() => { onViewChange('analysis') }, [onViewChange])
  return <>
    <div className={css.subTabsRow}>
      <ManagementTabs label="项目工作台视图" value={view} variant="segmented" onChange={changeView} items={VIEWS} />
    </div>
    {view === 'mine' && <div className={css.homeScroll}>
      <ProjectPersonalWorkbench t={t} home={home} projects={home.projects ?? []}
        onAskAssistant={onAskAssistant} onNavigate={onNavigate} onOpenAnalysis={openAnalysis} />
      <ProjectPortfolioOverview t={t} home={home} onNavigate={onNavigate} onOpenAnalysis={openAnalysis} />
    </div>}
    {view === 'analysis' && <ProjectAnalysisView home={home} onAskAssistant={onAskAssistant} onNavigate={onNavigate} />}
    {view === 'flow' && <div className={css.stack}><RoleBusinessFlow role="engineering" /></div>}
  </>
}
