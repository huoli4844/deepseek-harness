/** 项目工作台容器：统一加载工作台投影、切换七个一级页签、共享当前项目并处理跨页签下钻。 */
import { useCallback, useState } from 'react'
import type { StageTemplateDraft } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ProjectHomeStatus } from './ProjectHomeStatus.tsx'
import { selectedProject, type ProjectDetailTab } from './project-selection-viewmodel.ts'
import { useProjectHome } from './use-project-home.ts'
import { ProjectWorkbenchHome } from './ProjectWorkbenchHome.tsx'
import { ProjectOverviewPanel } from './ProjectWorkbenchOverview.tsx'
import { ProjectDeliveryPanel, ProjectRisksPanel, ProjectTasksPanel } from './ProjectWorkbenchPanels.tsx'
import { ProjectDocsPanel } from './ProjectWorkbenchDocuments.tsx'
import { ProjectEquipmentHoursPanel } from './ProjectEquipmentHoursPanel.tsx'
import type { ProjectListFilter, ProjectNavigationTarget } from './project-navigation.ts'
import type { DeliveryView, DocsView, HomeView, RisksView, TasksView, WorkbenchTab } from './project-workbench-model.ts'
import css from './project-workbench.module.css'

const TABS: readonly { readonly id: WorkbenchTab; readonly label: string }[] = [
  { id: 'home', label: '工作台' },
  { id: 'overview', label: '项目总览' },
  { id: 'tasks', label: '任务与执行' },
  { id: 'risks', label: '风险与变更' },
  { id: 'delivery', label: '交付与验收' },
  { id: 'docs', label: '文档与流程' },
  { id: 'equipment', label: '设备工时' },
]

/**
 * 渲染独立的项目工作台面板。
 * @param props - 本地化函数、项目助手回调与阶段模板草稿回调。
 * @returns 项目工作台页面。
 */
export function ProjectWorkbench({ t, onAskAssistant, onTemplateDraft }: {
  readonly t: WorkbenchT
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onTemplateDraft?: StageTemplateDraft | undefined
}) {
  const { state, retry, openConsent } = useProjectHome('project-operations')
  const [tab, setTab] = useState<WorkbenchTab>('home')
  const [homeView, setHomeView] = useState<HomeView>('mine')
  const [taskView, setTaskView] = useState<TasksView>('tasks')
  const [riskView, setRiskView] = useState<RisksView>('risks')
  const [deliveryView, setDeliveryView] = useState<DeliveryView>('deliveries')
  const [docsView, setDocsView] = useState<DocsView>('documents')
  const [projectFilter, setProjectFilter] = useState<ProjectListFilter>('all')
  const [selectedCode, setSelectedCode] = useState<string>()
  const [projectTab, setProjectTab] = useState<ProjectDetailTab>('overview')
  const changeTab = useCallback((value: string) => {
    const next = TABS.find(item => item.id === value)
    if (next !== undefined) setTab(next.id)
  }, [])
  const home = state.kind === 'ready' ? state.home : undefined
  const projects = home?.projects ?? []
  const project = selectedProject(projects, selectedCode)
  const selectProject = useCallback((code: string) => {
    // 保留当前详情页签：快捷入口带入里程碑意图后，点击项目卡可直接查看里程碑。
    setSelectedCode(code)
  }, [])
  const navigate = useCallback((target: ProjectNavigationTarget) => {
    if (target.homeView !== undefined) setHomeView(target.homeView)
    if (target.taskView !== undefined) setTaskView(target.taskView)
    if (target.riskView !== undefined) setRiskView(target.riskView)
    if (target.deliveryView !== undefined) setDeliveryView(target.deliveryView)
    if (target.docsView !== undefined) setDocsView(target.docsView)
    if (target.projectCode !== undefined) setSelectedCode(target.projectCode)
    if (target.projectTab !== undefined) setProjectTab(target.projectTab)
    else if (target.tab === 'overview' && target.projectCode !== undefined) setProjectTab('overview')
    if (target.projectFilter !== undefined) setProjectFilter(target.projectFilter)
    else if (target.tab === 'overview') setProjectFilter('all')
    setTab(target.tab)
  }, [])
  return <div className={css.page}>
    <header className={css.heading}>
      <ManagementTabs label="项目工作台导航" value={tab} variant="segmented" onChange={changeTab} items={TABS} />
    </header>
    {state.kind !== 'ready' && <ProjectHomeStatus t={t} state={state} onRetry={retry} onOpenConsent={openConsent} />}
    {home !== undefined && <div className={css.content} role="tabpanel"
      aria-label={TABS.find(item => item.id === tab)?.label ?? '项目工作台'} key={tab}>
      {tab === 'home' && <ProjectWorkbenchHome t={t} home={home} view={homeView} onViewChange={setHomeView}
        onAskAssistant={onAskAssistant} onNavigate={navigate} />}
      {tab === 'overview' && <ProjectOverviewPanel t={t} home={home} project={project}
        onSelectProject={selectProject} projectTab={projectTab} onProjectTabChange={setProjectTab}
        projectFilter={projectFilter} onProjectFilterChange={setProjectFilter} onRefreshHome={retry}
        onTemplateDraft={onTemplateDraft} onAskAssistant={onAskAssistant} />}
      {tab === 'tasks' && <ProjectTasksPanel t={t} projects={projects} project={project}
        onSelectProject={selectProject} onProjectTabChange={setProjectTab} view={taskView} onViewChange={setTaskView} />}
      {tab === 'risks' && <ProjectRisksPanel t={t} projects={projects} project={project}
        onSelectProject={selectProject} onProjectTabChange={setProjectTab} view={riskView} onViewChange={setRiskView} />}
      {tab === 'delivery' && <ProjectDeliveryPanel t={t} projects={projects} project={project}
        onSelectProject={selectProject} onProjectTabChange={setProjectTab} view={deliveryView} onViewChange={setDeliveryView} />}
      {tab === 'docs' && <ProjectDocsPanel t={t} projects={projects} project={project}
        onSelectProject={selectProject} onTemplateDraft={onTemplateDraft} view={docsView} onViewChange={setDocsView} />}
      {tab === 'equipment' && <ProjectEquipmentHoursPanel t={t} projects={projects} project={project}
        onSelectProject={selectProject} />}
    </div>}
  </div>
}
