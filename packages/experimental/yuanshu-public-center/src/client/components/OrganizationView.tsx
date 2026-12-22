/**
 * 组织架构展示组件：部门树列表、选中部门信息、成员列表、搜索与分页。
 *
 * 纯展示组件，只消费视图模型和注入回调；只读展示，不提供编辑、启停、角色分配或删除按钮。
 */
import { useState } from 'react'
import { IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DepartmentRowModel, OrganizationViewModel } from '../organization-viewmodel.ts'
import { FieldCard, InfoField, Pagination, SectionCard, SectionNotice, fieldValueText } from './Primitives.tsx'
import css from '../public-center.module.css'

/** 组织架构展示组件属性。 */
export interface OrganizationViewProps {
  readonly model: OrganizationViewModel
  readonly draftKeyword: string
  readonly onDraftKeywordChange: (value: string) => void
  readonly onSearch: () => void
  readonly onSelectDepartment: (id: number) => void
  readonly onPage: (page: number) => void
}

/** 渲染部门树列表；默认折叠全部节点，逐级展开显示下级部门。 */
function DepartmentTree({ model, onSelectDepartment }: {
  readonly model: OrganizationViewModel
  readonly onSelectDepartment: (id: number) => void
}) {
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<number>>(() => new Set())
  const rows = model.departments.rows
  const knownIds = new Set(rows.map(row => row.id))
  const roots: DepartmentRowModel[] = []
  const childrenByParent = new Map<number, DepartmentRowModel[]>()
  for (const row of rows) {
    const parentId = row.parentId > 0 && knownIds.has(row.parentId) ? row.parentId : 0
    if (parentId === 0) {
      roots.push(row)
      continue
    }
    const children = childrenByParent.get(parentId)
    if (children === undefined) childrenByParent.set(parentId, [row])
    else children.push(row)
  }
  const toggle = (id: number): void => {
    setExpandedIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const renderRow = (row: DepartmentRowModel) => {
    const children = childrenByParent.get(row.id) ?? []
    const hasChildren = row.hasChildren && children.length > 0
    const expanded = expandedIds.has(row.id)
    return (
      <li key={row.id} className={css.treeItem}>
        <div className={css.treeRow}>
          {hasChildren
            ? (
              <button
                type="button"
                className={css.treeToggle}
                aria-label={`${expanded ? '收起' : '展开'} ${row.name}`}
                aria-expanded={expanded}
                onClick={() => { toggle(row.id) }}
              >
                <IconChevronRightOutlineRegular size={14} aria-hidden />
              </button>
            )
            : <span className={css.treeToggleSpacer} aria-hidden />}
          <button
            type="button"
            className={css.treeButton}
            data-depth={row.depth > 5 ? 5 : row.depth}
            aria-pressed={model.selected.department?.id === row.id}
            onClick={() => { onSelectDepartment(row.id) }}
          >
            <span className={css.treeName}>{row.name}</span>
            {row.totalCount !== undefined && <span className={css.treeCount}>{row.totalCount}</span>}
          </button>
        </div>
        {hasChildren && expanded && (
          <ul className={css.treeChildren} role="group" aria-label={`${row.name} 下级部门`}>
            {children.map(renderRow)}
          </ul>
        )}
      </li>
    )
  }
  return (
    <SectionCard title="组织部门" note="展示当前账号可见的部门树，人数包含全部下级部门；不展示部门电话与邮箱等敏感字段。" className={css.orgTreePanel}>
      {model.departments.state !== 'ready'
        ? <SectionNotice state={model.departments.state} what="组织部门" />
        : model.departments.rows.length === 0
          ? (
            <dl className={css.fieldList}>
              <InfoField label="部门列表" field={model.departments.placeholder} />
            </dl>
          )
          : (
            <ul className={css.treeList} aria-label="部门列表">
              {roots.map(renderRow)}
            </ul>
          )}
    </SectionCard>
  )
}

/** 渲染选中部门信息。 */
function SelectedDepartment({ model }: { readonly model: OrganizationViewModel }) {
  const { department, countsState, placeholder } = model.selected
  return (
    <SectionCard title="部门信息" note="来源：组织部门树与组织成员统计；仅展示负责人与直属成员数。">
      {model.departments.state !== 'ready'
        ? <SectionNotice state={model.departments.state} what="部门信息" />
        : department === undefined
          ? (
            <dl className={css.fieldList}>
              <InfoField label="选中部门" field={placeholder} />
            </dl>
          )
          : (
            <div className={css.stackTight}>
              <div className={css.selectedHeader}>
                <strong className={css.selectedName}>{department.name}</strong>
                {department.parentName !== undefined && (
                  <span className={css.tag}>上级部门：{department.parentName}</span>
                )}
              </div>
              <div className={css.metricGrid}>
                <FieldCard label="部门负责人" field={department.leader} />
                {countsState === 'ready'
                  ? <FieldCard label="直属成员数" field={department.directMembers} />
                  : null}
              </div>
              {countsState !== 'ready' && (
                <SectionNotice state={countsState} what="部门直属成员数" />
              )}
            </div>
          )}
    </SectionCard>
  )
}

/** 渲染成员列表与分页。 */
function MemberList({
  model,
  draftKeyword,
  onDraftKeywordChange,
  onSearch,
  onPage,
}: {
  readonly model: OrganizationViewModel
  readonly draftKeyword: string
  readonly onDraftKeywordChange: (value: string) => void
  readonly onSearch: () => void
  readonly onPage: (page: number) => void
}) {
  const members = model.members
  return (
    <SectionCard title="部门成员" note={members.note} className={css.memberCard}>
      <form
        className={css.searchForm}
        onSubmit={(event) => {
          event.preventDefault()
          onSearch()
        }}
      >
        <label className={css.searchLabel}>
          搜索成员
          <input
            className={css.searchInput}
            type="search"
            value={draftKeyword}
            placeholder="按姓名或账号搜索"
            aria-label="搜索成员"
            onChange={(event) => { onDraftKeywordChange(event.target.value) }}
          />
        </label>
        <button type="submit" className={css.actionButton} disabled={members.state === 'loading'}>搜索</button>
        {members.keyword !== '' && <span className={css.hint}>当前关键词：{members.keyword}</span>}
      </form>
      {members.state !== 'ready'
        ? <SectionNotice state={members.state} what="成员列表" />
        : (
          <>
            <p className={css.memberSummary}>
              {model.selected.department === undefined
                ? '全部部门'
                : `当前部门：${model.selected.department.name}`} · 共 {members.total} 条
            </p>
            <div className={css.memberScroll}>
              {members.rows.length === 0
                ? (
                  <dl className={css.fieldList}>
                    <InfoField label="成员列表" field={members.placeholder} />
                  </dl>
                )
                : (
                  <ul className={css.memberList} aria-label="成员列表">
                    {members.rows.map(row => (
                      <li key={row.id} className={css.memberRow}>
                        <span className={css.memberHeader}>
                          <strong>{row.displayName}</strong>
                          <span className={css.tag}>{row.statusLabel}</span>
                        </span>
                        <span className={css.memberMeta}>
                          账号：{row.username ?? '— — —'} · 部门：{row.departmentName} · 角色：{row.rolesLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
            </div>
            <Pagination
              page={members.page}
              pageCount={members.pageCount}
              pages={members.pages}
              pageSize={members.pageSize}
              onPage={onPage}
              ariaLabel="成员分页"
            />
          </>
        )}
    </SectionCard>
  )
}

/**
 * 渲染组织架构页面。
 * @param props - 视图模型、搜索草稿与选择/分页回调。
 * @returns 组织架构页面元素。
 */
export function OrganizationView({
  model,
  draftKeyword,
  onDraftKeywordChange,
  onSearch,
  onSelectDepartment,
  onPage,
}: OrganizationViewProps) {
  const departmentCount = model.departments.state === 'ready' ? `${model.departments.rows.length} 个` : '— — —'
  const memberTotal = model.members.state === 'ready' ? `${model.members.total} 人` : '— — —'
  const pageMembers = model.members.state === 'ready' ? `${model.members.rows.length} 人` : '— — —'
  const department = model.selected.department
  const directMembers = department !== undefined && model.selected.countsState === 'ready'
    ? fieldValueText(department.directMembers)
    : '— — —'
  return (
    <div className={css.orgLayout}>
      <section className={css.orgHero} aria-label="组织概览">
        <div className={css.orgHeroText}>
          <span className={css.orgHeroEyebrow}>公共中心 · 组织架构</span>
          <h2 className={css.orgHeroTitle}>组织与成员概览</h2>
        </div>
        <div className={css.orgKpis} aria-label="组织统计">
          <article className={css.orgKpi}><span>可见部门</span><strong>{departmentCount}</strong><small>当前账号可见范围</small></article>
          <article className={css.orgKpi}><span>成员总数</span><strong>{memberTotal}</strong><small>当前查询范围</small></article>
          <article className={css.orgKpi}><span>当前部门直属</span><strong>{directMembers}</strong><small>选中部门直属成员</small></article>
          <article className={css.orgKpi}><span>当前页成员</span><strong>{pageMembers}</strong><small>当前分页结果</small></article>
        </div>
      </section>
      <div className={css.orgColumns}>
        <DepartmentTree model={model} onSelectDepartment={onSelectDepartment} />
        <div className={css.orgSide}>
          <SelectedDepartment model={model} />
          <MemberList
            model={model}
            draftKeyword={draftKeyword}
            onDraftKeywordChange={onDraftKeywordChange}
            onSearch={onSearch}
            onPage={onPage}
          />
        </div>
      </div>
    </div>
  )
}
