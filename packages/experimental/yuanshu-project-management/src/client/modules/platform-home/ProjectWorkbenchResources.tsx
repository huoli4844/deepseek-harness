/** 项目管理工作台共享资源面板：项目选择、按项目资源表、工程变更边界与 SOP 展示。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ProjectManagementDetails } from './ProjectManagementDetails.tsx'
import type { ManagementTab } from './project-management-model.ts'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import { ProjectSop } from '../project-sop/ProjectSop.tsx'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import css from './project-workbench.module.css'

/**
 * 渲染项目选择下拉框；项目卡缺省时不显示。
 * @param props - 项目卡列表、当前项目编码与切换回调。
 * @returns 项目选择控件或空。
 */
export function ProjectPicker({ projects, selectedCode, onChange }: {
  readonly projects: readonly ProjectCardData[]
  readonly selectedCode: string
  readonly onChange: (code: string) => void
}) {
  if (projects.length === 0) return null
  return <label className={css.picker}>项目
    <select aria-label="选择项目" value={selectedCode} onChange={(event) => { onChange(event.target.value) }}>
      {projects.map(card => <option key={card.code} value={card.code}>{card.code} · {card.name}</option>)}
    </select>
  </label>
}

/**
 * 展示无法按项目读取资源时的说明。
 * @param props - 说明文案。
 * @returns 占位与说明卡片。
 */
export function NoProjectNotice({ label }: { readonly label: string }) {
  return <div className={css.notice}>
    <div className={css.missingBlock}><MissingValue status="pending" source="岗位工作台投影" /></div>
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
 * 工程变更子页：接口目录未给出响应字段契约，按 B 类展示说明，不伪造变更行。
 * @returns 工程变更能力边界说明。
 */
export function ProjectEngineeringBoundary() {
  return <section className={css.notice} aria-label="工程变更">
    <header className={css.noticeHead}><h2>工程变更</h2><span className={css.badge} data-status="pending">B 类 · 字段待确认</span></header>
    <p className={css.noticeLead}>工程变更接口路径存在，但逐行响应字段契约尚未确认</p>
    <p className={css.noticeText}>接口目录中已列出项目工程变更及其影响、验证子资源路径，但未提供响应字段定义；页面在字段确认前不展示虚构变更行，也不提供写入口。</p>
    <ul className={css.boundaryList}>
      <li>待确认字段：工程变更编号、项目、变更名称、变更类型、状态、影响项、验证项、关闭日期与验证结论；名称以正式接口契约为准。</li>
      <li>工程变更影响与验证明细子资源路径同样待确认响应字段，暂不读取或拼接为汇总行。</li>
      <li>项目风险与项目变更请在各自子页签查看；工程变更写操作未纳入宿主白名单。</li>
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
      <header className={css.noticeHead}><h2>SOP 与流程</h2><span className={css.badge} data-status="ready">复用现有能力</span></header>
      <p className={css.noticeText}>项目标准流程沿用现有 SOP 展示；业务流程与证据通过既有业务流程入口查看，项目相关流程标识以实际返回为准，不按中文名称猜测 key。</p>
      <ul className={css.boundaryList}>
        <li>项目 SOP 与文档模板沿用现有能力，不新增写操作入口。</li>
        <li>流程可见不等于可写；审批与写入仍需在对应业务单据中按权限办理。</li>
      </ul>
    </section>
  </div>
}
