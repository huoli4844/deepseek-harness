/** 项目管理工作台共享资源面板：项目选择、按项目资源表、工程变更边界与 SOP 展示。 */
import { useState } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ProjectManagementDetails } from './ProjectManagementDetails.tsx'
import type { ManagementTab } from './project-management-model.ts'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import { ProjectSop } from '../project-sop/ProjectSop.tsx'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import css from './project-workbench.module.css'

/**
 * 渲染项目选择器：支持按项目名称或编码查找并切换项目；项目卡缺省时不显示。
 * @param props - 项目卡列表、当前项目编码与切换回调。
 * @returns 项目选择控件或空。
 */
export function ProjectPicker({ projects, selectedCode, onChange }: {
  readonly projects: readonly ProjectCardData[]
  readonly selectedCode: string
  readonly onChange: (code: string) => void
}) {
  const [query, setQuery] = useState('')
  if (projects.length === 0) return null
  const needle = query.trim().toLocaleLowerCase('zh-CN')
  const matched = needle === ''
    ? projects
    : projects.filter(card => `${card.code} ${card.name}`.toLocaleLowerCase('zh-CN').includes(needle))
  const selected = projects.find(card => card.code === selectedCode)
  const options = selected === undefined || matched.some(card => card.code === selected.code)
    ? matched : [selected, ...matched]
  return <div className={css.pickerGroup}>
    <label className={css.pickerSearch}>查找项目
      <input type="search" aria-label="查找项目" placeholder="按项目名称或编码查找"
        value={query} onChange={(event) => { setQuery(event.target.value) }} />
    </label>
    <label className={css.picker}>项目
      <select aria-label="选择项目" value={selectedCode} onChange={(event) => {
        onChange(event.target.value)
        setQuery('')
      }}>
        {options.map(card => <option key={card.code} value={card.code}>{card.code} · {card.name}</option>)}
      </select>
    </label>
    {needle !== '' && <span className={css.pickerHint}>
      {matched.length === 0 ? '没有匹配的项目' : `匹配 ${matched.length} 个项目`}
    </span>}
  </div>
}

/**
 * 展示无法按项目读取资源时的说明。
 * @param props - 说明文案。
 * @returns 占位与说明卡片。
 */
export function NoProjectNotice({ label }: { readonly label: string }) {
  return <div className={css.notice}>
    <div className={css.missingBlock}><MissingValue status="pending" source="岗位工作台" /></div>
    <p className={css.noticeText}>{label}</p>
  </div>
}

/**
 * 按所选项目加载既有项目资源表；未选到项目时明确说明。
 * @param props - 本地化函数、项目卡、资源页签、页签切换回调与空项目说明。
 * @returns 项目资源表或空项目说明。
 */
export function ProjectResourceContent({ t, project, tab, onProjectTabChange, emptyLabel }: {
  readonly t: WorkbenchT
  readonly project?: ProjectCardData | undefined
  readonly tab: ManagementTab
  readonly onProjectTabChange: (tab: ProjectDetailTab) => void
  readonly emptyLabel: string
}) {
  if (project === undefined) return <NoProjectNotice label={emptyLabel} />
  return <ProjectManagementDetails key={`${project.code}-${tab}`} card={project} tab={tab} t={t} onTabChange={onProjectTabChange} />
}

/**
 * 工程变更子页：当前尚未开放变更明细，以业务说明展示，不伪造变更行。
 * @returns 工程变更暂未开放说明。
 */
export function ProjectEngineeringBoundary() {
  return <section className={css.notice} aria-label="工程变更">
    <header className={css.noticeHead}><h2>工程变更</h2><span className={css.badge} data-status="not-connected">暂未开放</span></header>
    <p className={css.noticeLead}>工程变更记录暂未开放线上查看</p>
    <p className={css.noticeText}>当前尚未开放项目工程变更的明细数据，因此不展示工程变更记录，也不提供线上办理入口。</p>
    <ul className={css.boundaryList}>
      <li>后续可查看的信息：工程变更编号、所属项目、变更名称、变更类型、状态、影响项、验证项、关闭日期与验证结论。</li>
      <li>工程变更的影响项与验证项明细暂未开放，暂不汇总展示。</li>
      <li>项目风险与项目变更请在各自页签查看和办理。</li>
    </ul>
  </section>
}

/**
 * SOP 与流程子页：复用现有项目标准流程，不按中文名称猜测业务流程 key。
 * @param props - 本地化函数与当前项目卡。
 * @returns 项目 SOP 与流程说明。
 */
export function ProjectSopPanel({ t, project }: {
  readonly t: WorkbenchT
  readonly project?: ProjectCardData | undefined
}) {
  return <div className={css.stack}>
    <ProjectSop t={t} project={project} />
    <section className={css.notice} aria-label="SOP 与流程说明">
      <header className={css.noticeHead}><h2>SOP 与流程</h2><span className={css.badge} data-status="ready">沿用项目标准流程</span></header>
      <p className={css.noticeText}>项目标准流程沿用现有 SOP 展示；涉及跨部门审批的业务流程可在「工作台 · 业务流程」中查看。</p>
      <ul className={css.boundaryList}>
        <li>项目 SOP 与阶段文档模板用于查阅和阶段文档准备，当前不提供线上修改入口。</li>
        <li>审批与修改仍需在对应业务单据中按权限办理。</li>
      </ul>
    </section>
  </div>
}
