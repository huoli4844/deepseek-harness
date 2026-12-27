/** 项目总览页签：项目卡列表、项目助手与所选项目详情入口。 */
import type { StageTemplateDraft } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import { ProjectCardList } from './ProjectCardList.tsx'
import { ProjectSelectionDetails } from './ProjectSelectionDetails.tsx'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import { projectAssistantContext } from './project-workbench-viewmodel.ts'
import type { ProjectHome } from './project-home-model.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import { ProjectAssistant } from './ProjectAssistant.tsx'
import css from './project-workbench.module.css'

const PROJECT_PROMPTS = ['汇总当前项目的进度、风险与交付', '生成本周项目周报草稿'] as const

/**
 * 渲染项目总览：项目列表复用项目卡、项目详情与阶段模板入口。
 * @param props - 本地化函数、首页数据、当前项目与详情页签状态。
 * @returns 项目总览页签内容。
 */
export function ProjectOverviewPanel({
  t, home, project, onSelectProject, projectTab, onProjectTabChange, onTemplateDraft, onAskAssistant,
}: {
  readonly t: WorkbenchT
  readonly home: ProjectHome
  readonly project?: ProjectCardData | undefined
  readonly onSelectProject: (code: string) => void
  readonly projectTab: ProjectDetailTab
  readonly onProjectTabChange: (tab: ProjectDetailTab) => void
  readonly onTemplateDraft?: StageTemplateDraft | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const projects = home.projects ?? []
  return <div className={css.stack}>
    {projects.length > 0
      ? <ProjectCardList t={t} cards={projects} selectedCode={project?.code ?? ''} onSelect={onSelectProject} />
      : home.rows.length > 0
        ? <ul className={css.fallbackCards} aria-label="项目列表">
          {home.rows.map((row, index) => <li key={index}>
            <strong>{row.title}</strong>{row.detail !== '' && <small>{row.detail}</small>}
          </li>)}
        </ul>
        : <div className={css.missingBlock}>
          <MissingValue status="pending" source="岗位工作台投影" />
          <p className={css.muted}>当前岗位投影未返回项目列表。</p>
        </div>}
    {project !== undefined && <>
      <ProjectAssistant title={`当前项目 ${project.code}`} prompts={PROJECT_PROMPTS}
        context={projectAssistantContext(project)} onAskAssistant={onAskAssistant} />
      <ProjectSelectionDetails t={t} card={project} tab={projectTab} onTabChange={onProjectTabChange}
        onTemplateDraft={onTemplateDraft} />
    </>}
  </div>
}
