/** 项目管理 SOP 容器：只管理流程节点切换和收展，不改变业务项目状态。 */
/* oxlint-disable react-perf/jsx-no-new-function-as-prop -- 展开切换回调需要更新当前展开状态。 */
import { useState } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from '../platform-home/ProjectCardList.tsx'
import type { ProjectSopStage } from './project-sop-model.ts'
import { completedProjectSopStages } from './project-sop-progress.ts'
import { ProjectSopView } from './ProjectSopView.tsx'

/** 在项目管理页顶部展示标准流程。 */
export function ProjectSop({ t, project }: { readonly t: WorkbenchT; readonly project?: ProjectCardData | undefined }) {
  const [selected, setSelected] = useState<ProjectSopStage>('requirements')
  const [expanded, setExpanded] = useState(true)
  return <ProjectSopView t={t} selected={selected} expanded={expanded}
    completed={completedProjectSopStages(project)}
    onSelect={setSelected} onToggle={() => { setExpanded(value => !value) }} />
}
