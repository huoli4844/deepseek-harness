/** 项目管理工作台首页页签：在「我的工作台」与「项目分析」之间切换。 */
import { useCallback, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { ManagementTabs } from '../../shared/management/ManagementTabs.tsx'
import type { ProjectHome } from './project-home-model.ts'
import type { WorkbenchTab } from './project-workbench-model.ts'
import { ProjectPortfolioOverview } from './ProjectPortfolioOverview.tsx'
import { ProjectPersonalWorkbench } from './ProjectPersonalWorkbench.tsx'
import { ProjectAnalysisView } from './ProjectAnalysisView.tsx'
import css from './project-workbench.module.css'

const VIEWS = [{ id: 'mine', label: '我的工作台' }, { id: 'analysis', label: '项目分析' }] as const

/**
 * 渲染项目管理首页子页签。
 * @param props - 本地化函数、工作台首页数据、页签导航与项目助手回调。
 * @returns 我的工作台或项目分析视图。
 */
export function ProjectWorkbenchHome({ t, home, onAskAssistant, onOpenTab, onSelectProject }: {
  readonly t: WorkbenchT
  readonly home: ProjectHome
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onOpenTab?: ((tab: WorkbenchTab) => void) | undefined
  readonly onSelectProject?: ((code: string) => void) | undefined
}) {
  const [view, setView] = useState<'mine' | 'analysis'>('mine')
  const changeView = useCallback((value: string) => {
    if (value === 'mine' || value === 'analysis') setView(value)
  }, [])
  const openAnalysis = useCallback(() => { setView('analysis') }, [])
  return <>
    <div className={css.subTabsRow}>
      <ManagementTabs label="项目工作台视图" value={view} variant="segmented" onChange={changeView} items={VIEWS} />
    </div>
    {view === 'mine' && <div className={css.homeScroll}>
      <ProjectPortfolioOverview t={t} home={home} onOpenTab={onOpenTab} onSelectProject={onSelectProject}
        onOpenAnalysis={openAnalysis} />
      <ProjectPersonalWorkbench home={home} onAskAssistant={onAskAssistant} />
    </div>}
    {view === 'analysis' && <ProjectAnalysisView home={home} onAskAssistant={onAskAssistant} />}
  </>
}
