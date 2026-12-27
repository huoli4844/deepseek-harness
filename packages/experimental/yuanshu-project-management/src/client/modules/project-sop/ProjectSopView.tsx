/** 项目管理 SOP 展示层：按固定节点显示流程和所选节点详情；不持有状态或请求数据。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { projectSopNodes, type ProjectSopStage } from './project-sop-model.ts'
import css from './project-sop.module.css'

/** 渲染可点击的流程节点和当前节点的责任、交付与控制点。 */
export function ProjectSopView({ t, selected, expanded, completed, onSelect, onToggle }: {
  readonly t: WorkbenchT
  readonly selected: ProjectSopStage
  readonly expanded: boolean
  readonly completed: ReadonlySet<ProjectSopStage>
  readonly onSelect: (stage: ProjectSopStage) => void
  readonly onToggle: () => void
}) {
  const current = projectSopNodes.find(node => node.id === selected)
  if (current === undefined) return null
  return <section className={css.root} aria-label={t('prj.sop.title')}>
    <div className={css.header}>
      <div className={css.heading}>
        <strong>{t('prj.sop.title')}</strong>
        <span>{t('prj.sop.summary')}</span>
      </div>
      <button type="button" className={css.toggle} aria-expanded={expanded} onClick={onToggle}>
        {t(expanded ? 'prj.sop.collapse' : 'prj.sop.expand')}
      </button>
    </div>
    {expanded && <>
      <div className={css.scroller}>
        <div className={css.steps} role="tablist" aria-label={t('prj.sop.title')}>
          {projectSopNodes.map(node => <button key={node.id} type="button" role="tab"
            id={`project-sop-${node.id}`} aria-selected={selected === node.id}
            aria-controls="project-sop-detail"
            data-completed={completed.has(node.id)}
            title={completed.has(node.id) ? t('prj.sop.completed') : undefined}
            className={`${css.step} ${selected === node.id ? css.selected : ''} ${node.id === 'review' ? css.review : ''} ${completed.has(node.id) ? css.completed : ''} ${completed.has(node.id) && selected === node.id ? css.completedSelected : ''}`}
            onClick={() => { onSelect(node.id) }}>
            <span className={css.stepNumber}>{node.number}</span>
            <strong>{t(node.titleKey)}</strong>
            <small>{t(node.roleKey)}</small>
          </button>)}
        </div>
      </div>
      <dl className={css.detail} role="tabpanel" id="project-sop-detail" aria-labelledby={`project-sop-${current.id}`}>
        <div><dt>{t('prj.sop.role')}</dt><dd>{t(current.roleKey)}</dd></div>
        <div><dt>{t('prj.sop.deliverable')}</dt><dd>{t(current.deliverableKey)}</dd></div>
        <div><dt>{t('prj.sop.control')}</dt><dd className={css.control}>{t(current.controlKey)}</dd></div>
      </dl>
    </>}
  </section>
}
