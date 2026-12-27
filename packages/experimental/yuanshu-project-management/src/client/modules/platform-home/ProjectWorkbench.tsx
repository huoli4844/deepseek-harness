/** 项目工作台容器：统一加载工作台投影、切换七个一级页签并共享当前所选项目。 */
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
import css from './project-workbench.module.css'

const TABS = [
  { id: 'home', label: '工作台' },
  { id: 'overview', label: '项目总览' },
  { id: 'tasks', label: '任务与执行' },
  { id: 'risks', label: '风险与变更' },
  { id: 'delivery', label: '交付与验收' },
  { id: 'docs', label: '文档与流程' },
  { id: 'equipment', label: '设备工时' },
] as const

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
  const [tab, setTab] = useState<typeof TABS[number]['id']>('home')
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
    setSelectedCode(code)
    setProjectTab('overview')
  }, [])
  const scoped = { t, projects, project, onSelectProject: selectProject, onProjectTabChange: setProjectTab }
  return <div className={css.page}>
    <header className={css.heading}>
      <ManagementTabs label="项目工作台导航" value={tab} variant="segmented" onChange={changeTab} items={TABS} />
    </header>
    {state.kind !== 'ready' && <ProjectHomeStatus t={t} state={state} onRetry={retry} onOpenConsent={openConsent} />}
    {home !== undefined && <div className={css.content} role="tabpanel"
      aria-label={TABS.find(item => item.id === tab)?.label ?? '项目工作台'} key={tab}>
      {tab === 'home' && <ProjectWorkbenchHome t={t} home={home} onAskAssistant={onAskAssistant}
        onOpenTab={setTab} onSelectProject={selectProject} />}
      {tab === 'overview' && <ProjectOverviewPanel t={t} home={home} project={project}
        onSelectProject={selectProject} projectTab={projectTab} onProjectTabChange={setProjectTab}
        onTemplateDraft={onTemplateDraft} onAskAssistant={onAskAssistant} />}
      {tab === 'tasks' && <ProjectTasksPanel {...scoped} />}
      {tab === 'risks' && <ProjectRisksPanel {...scoped} />}
      {tab === 'delivery' && <ProjectDeliveryPanel {...scoped} />}
      {tab === 'docs' && <ProjectDocsPanel t={t} projects={projects} project={project}
        onSelectProject={selectProject} onTemplateDraft={onTemplateDraft} />}
      {tab === 'equipment' && <ProjectEquipmentHoursPanel />}
    </div>}
  </div>
}
