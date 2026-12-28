/**
 * 组织架构页面展示组件：顶部概览小卡片、左侧组织树与右侧选中节点属性。
 *
 * 纯展示组件，只消费视图模型和注入选择回调；只读展示，不提供编辑、启停、角色分配或删除按钮。
 */
import type { OrganizationSelection, OrganizationViewModel } from '../organization-viewmodel.ts'
import { OrganizationDetail } from './OrganizationDetail.tsx'
import { OrganizationTree } from './OrganizationTree.tsx'
import { publicCenterCss as css } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 组织架构页面展示组件属性。 */
export interface OrganizationViewProps {
  readonly model: OrganizationViewModel
  readonly keyword: string
  readonly onKeywordChange: (value: string) => void
  readonly onSelect: (selection: OrganizationSelection) => void
}

/**
 * 渲染组织架构页面。
 * @param props - 视图模型、搜索关键词与节点选择回调。
 * @returns 组织架构页面元素。
 */
export function OrganizationView({ model, keyword, onKeywordChange, onSelect }: OrganizationViewProps) {
  const stats = model.stats
  return (
    <div className={css.orgLayout}>
      <section className={css.orgHero} aria-label="组织概览">
        <div className={css.orgHeroText}>
          <span className={css.orgHeroEyebrow}>公共中心 · 组织架构</span>
          <h2 className={css.orgHeroTitle}>组织与成员概览</h2>
        </div>
        <div className={css.orgKpis} aria-label="组织统计">
          <article className={css.orgKpi}><span>可见部门</span><strong>{stats.departments}</strong><small>当前账号可见范围</small></article>
          <article className={css.orgKpi}><span>成员总数</span><strong>{stats.members}</strong><small>当前账号可见成员</small></article>
          <article className={css.orgKpi}><span>当前部门直属</span><strong>{stats.directMembers}</strong><small>所选部门直属成员</small></article>
          <article className={css.orgKpi}><span>未匹配部门</span><strong>{stats.unassigned}</strong><small>未匹配到部门的成员</small></article>
        </div>
      </section>
      <div className={css.orgColumns}>
        <OrganizationTree model={model} keyword={keyword} onKeywordChange={onKeywordChange} onSelect={onSelect} />
        <div className={css.orgSide}>
          <OrganizationDetail selected={model.selected} />
        </div>
      </div>
    </div>
  )
}
