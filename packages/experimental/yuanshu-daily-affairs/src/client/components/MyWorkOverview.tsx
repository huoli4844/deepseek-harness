/** 我的工作总览头部：今日问候、岗位范围与数据更新提示，不重复展示各区块已有内容。 */
import type { MyWorkViewModel } from '../my-work-viewmodel.ts'
import css from '../public-center.module.css'

/**
 * 渲染我的工作总览头部。
 * @param props - 我的工作视图模型与项目数量展示开关。
 * @returns 个人工作总览头部元素。
 */
export function MyWorkOverview({ model, showProjectTotal = true, showExecutiveSections = true }: {
  readonly model: MyWorkViewModel
  readonly showProjectTotal?: boolean | undefined
  readonly showExecutiveSections?: boolean | undefined
}) {
  const roles = model.header.roles
  const scope = roles.map(role => role.scope).filter((value, index, list) => list.indexOf(value) === index).join('；')
  const title = (showExecutiveSections ? model.briefing.greeting : undefined) ?? '今日工作概览'
  const eyebrow = model.header.workbench === undefined ? '日常事务 · 我的工作' : `${model.header.workbench} · 我的工作`
  const projectTotal = model.projectTotal.state === 'ready' && model.projectTotal.total !== undefined
    ? String(model.projectTotal.total)
    : '— — —'
  return (
    <section className={css.myWorkHero} aria-label="个人工作总览">
      <div className={css.myWorkHeroText}>
        <span className={css.myWorkHeroEyebrow}>{eyebrow}</span>
        <h2 className={css.myWorkHeroTitle}>{title}</h2>
        <div className={css.myWorkIdentity}>
          {model.header.tenant !== undefined && <span className={css.myWorkIdentityItem}>{model.header.tenant}</span>}
          {roles.map(role => <span key={role.id} className={css.myWorkRoleBadge}>{role.name}</span>)}
          {roles.length === 0 && <span className={css.myWorkIdentityItem}>岗位范围待确认</span>}
        </div>
        <p className={css.myWorkHeroNote}>{scope === '' ? '未读取到岗位数据范围，当前仅展示已授权数据' : `数据范围：${scope}`}</p>
      </div>
      <div className={css.myWorkHeroMeta}>
        {showProjectTotal && <span>可访问项目 <strong>{projectTotal}</strong></span>}
        <span>数据更新于 {model.loadedAt}</span>
      </div>
    </section>
  )
}
