/**
 * 组织架构页面展示组件：顶部概览小卡片、左侧组织树与右侧选中节点属性。
 *
 * 纯展示组件，只消费视图模型和注入选择回调；只读展示，不提供编辑、启停、角色分配或删除按钮。
 * 左右两栏之间可拖动分隔条调宽（键盘左右方向键微调 16px），宽度持久化到本机配置。
 */
import { useCallback, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import type { OrganizationSelection, OrganizationViewModel } from '../organization-viewmodel.ts'
import { clampOrgTreeWidth, loadOrgTreeWidth, ORG_TREE_WIDTH_MAX, ORG_TREE_WIDTH_MIN, saveOrgTreeWidth } from '../organization-layout.ts'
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
  const [treeWidth, setTreeWidth] = useState(loadOrgTreeWidth)
  const [resizing, setResizing] = useState(false)
  const columnsRef = useRef<HTMLDivElement>(null)
  // 以列容器左缘为基准换算宽度：分隔条在左栏之后，指针 clientX 减容器左缘即目标栏宽。
  const setWidth = useCallback((next: number) => {
    const width = clampOrgTreeWidth(next)
    setTreeWidth(width)
    saveOrgTreeWidth(width)
  }, [])
  const onDividerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setResizing(true)
  }, [])
  const onDividerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (!resizing) return
    const columns = columnsRef.current
    if (columns === null) return
    setWidth(event.clientX - columns.getBoundingClientRect().left)
  }, [resizing, setWidth])
  const endResize = useCallback(() => { setResizing(false) }, [])
  const onDividerKey = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); setWidth(treeWidth - 16) }
    else if (event.key === 'ArrowRight') { event.preventDefault(); setWidth(treeWidth + 16) }
  }, [treeWidth, setWidth])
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
      <div ref={columnsRef} className={resizing ? `${css.orgColumns} ${css.orgColumnsResizing}` : css.orgColumns}
        style={{ gridTemplateColumns: `minmax(0, ${String(treeWidth)}px) 6px minmax(0, 1fr)` }}>
        <OrganizationTree model={model} keyword={keyword} onKeywordChange={onKeywordChange} onSelect={onSelect} />
        <div role="separator" aria-orientation="vertical" aria-label="拖动调整组织树宽度"
          aria-valuemin={ORG_TREE_WIDTH_MIN} aria-valuemax={ORG_TREE_WIDTH_MAX} aria-valuenow={treeWidth}
          tabIndex={0} title="拖动或用左右方向键调整左侧宽度"
          className={resizing ? css.orgDividerOn : css.orgDivider}
          onPointerDown={onDividerDown} onPointerMove={onDividerMove}
          onPointerUp={endResize} onPointerCancel={endResize} onKeyDown={onDividerKey} />
        <div className={css.orgSide}>
          <OrganizationDetail selected={model.selected} />
        </div>
      </div>
    </div>
  )
}
