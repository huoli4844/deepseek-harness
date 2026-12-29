/** 任务与执行、风险与变更、交付与验收页签：按受控子页签读取所选项目资源，并保留暂未开放能力的业务说明。 */
import { useCallback } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import type { DeliveryView, RisksView, TasksView } from './project-workbench-model.ts'
import { ProjectEngineeringBoundary, ProjectPicker, ProjectResourceContent } from './ProjectWorkbenchResources.tsx'
import css from './project-workbench.module.css'

const TASK_VIEWS = [{ id: 'tasks', label: '项目任务' }, { id: 'gates', label: '项目门禁' }] as const
const RISK_VIEWS = [{ id: 'risks', label: '项目风险' }, { id: 'changes', label: '项目变更' }, { id: 'engineering', label: '工程变更' }] as const
const DELIVERY_VIEWS = [{ id: 'deliveries', label: '项目交付' }, { id: 'acceptances', label: '验收记录' }] as const

/** 按项目读取资源的页签共用属性。 */
interface ScopedProps {
  readonly t: WorkbenchT
  readonly projects: readonly ProjectCardData[]
  readonly project?: ProjectCardData | undefined
  readonly onSelectProject: (code: string) => void
  readonly onProjectTabChange: (tab: ProjectDetailTab) => void
}

function isOneOf<T extends string>(value: string, items: readonly { readonly id: T }[]): value is T {
  return items.some(item => item.id === value)
}

/**
 * 渲染任务与执行页签：项目任务与项目门禁按所选项目读取。
 * @param props - 页签共用属性、当前子页签与子页签切换回调。
 * @returns 任务与执行页签内容。
 */
export function ProjectTasksPanel({ t, projects, project, onSelectProject, onProjectTabChange, view, onViewChange }: ScopedProps & {
  readonly view: TasksView
  readonly onViewChange: (view: TasksView) => void
}) {
  const changeView = useCallback((value: string) => {
    if (isOneOf(value, TASK_VIEWS)) onViewChange(value)
  }, [onViewChange])
  return <>
    <div className={css.subTabsRow}>
      <ManagementTabs label="任务与执行视图" value={view} variant="segmented"
        onChange={changeView} items={TASK_VIEWS} />
      <ProjectPicker projects={projects} selectedCode={project?.code ?? ''} onChange={onSelectProject} />
    </div>
    <div className={css.stack}>
      <ProjectResourceContent t={t} project={project} tab={view} onProjectTabChange={onProjectTabChange}
        emptyLabel={`当前工作台暂未返回项目列表，无法选择项目查看${view === 'tasks' ? '任务' : '门禁'}。`} />
    </div>
  </>
}

/**
 * 渲染风险与变更页签：项目风险、项目变更按项目读取，工程变更以业务说明展示暂未开放。
 * @param props - 页签共用属性、当前子页签与子页签切换回调。
 * @returns 风险与变更页签内容。
 */
export function ProjectRisksPanel({ t, projects, project, onSelectProject, onProjectTabChange, view, onViewChange }: ScopedProps & {
  readonly view: RisksView
  readonly onViewChange: (view: RisksView) => void
}) {
  const changeView = useCallback((value: string) => {
    if (isOneOf(value, RISK_VIEWS)) onViewChange(value)
  }, [onViewChange])
  return <>
    <div className={css.subTabsRow}>
      <ManagementTabs label="风险与变更视图" value={view} variant="segmented"
        onChange={changeView} items={RISK_VIEWS} />
      {view !== 'engineering' && <ProjectPicker projects={projects} selectedCode={project?.code ?? ''} onChange={onSelectProject} />}
    </div>
    <div className={css.scroll}>
      {view === 'engineering'
        ? <ProjectEngineeringBoundary />
        : <ProjectResourceContent t={t} project={project} tab={view} onProjectTabChange={onProjectTabChange}
          emptyLabel={`当前工作台暂未返回项目列表，无法选择项目查看${view === 'risks' ? '风险' : '变更'}。`} />}
    </div>
  </>
}

/**
 * 渲染交付与验收页签：项目交付与验收记录按所选项目读取。
 * @param props - 页签共用属性、当前子页签与子页签切换回调。
 * @returns 交付与验收页签内容。
 */
export function ProjectDeliveryPanel({ t, projects, project, onSelectProject, onProjectTabChange, view, onViewChange }: ScopedProps & {
  readonly view: DeliveryView
  readonly onViewChange: (view: DeliveryView) => void
}) {
  const changeView = useCallback((value: string) => {
    if (isOneOf(value, DELIVERY_VIEWS)) onViewChange(value)
  }, [onViewChange])
  return <>
    <div className={css.subTabsRow}>
      <ManagementTabs label="交付与验收视图" value={view} variant="segmented"
        onChange={changeView} items={DELIVERY_VIEWS} />
      <ProjectPicker projects={projects} selectedCode={project?.code ?? ''} onChange={onSelectProject} />
    </div>
    <div className={css.stack}>
      <ProjectResourceContent t={t} project={project} tab={view} onProjectTabChange={onProjectTabChange}
        emptyLabel={`当前工作台暂未返回项目列表，无法选择项目查看${view === 'deliveries' ? '交付' : '验收'}。`} />
    </div>
  </>
}
