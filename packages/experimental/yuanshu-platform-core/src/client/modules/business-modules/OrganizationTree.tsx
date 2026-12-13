/** 部门与人员树：成员挂在直属部门下；仅负责展开和选择，不请求数据。 */
import { useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { DepartmentNode, OrganizationMember } from './organization-model.ts'
import { OrganizationMemberAvatar } from './OrganizationMemberAvatar.tsx'
import css from './organization.module.css'

interface BranchProps {
  readonly nodes: readonly DepartmentNode[]
  readonly groups: ReadonlyMap<number, readonly OrganizationMember[]>
  readonly depth: number
  readonly collapsed: ReadonlySet<number>
  readonly selectedMemberId: number | undefined
  readonly t: WorkbenchT
  readonly onToggle: (id: number) => void
  readonly onSelectMember: (member: OrganizationMember) => void
}

/** 渲染指定层级的部门与直属人员。 */
function TreeBranch({ nodes, groups, depth, collapsed, selectedMemberId, t, onToggle, onSelectMember }: BranchProps) {
  return <>
    {nodes.map((node) => {
      const direct = groups.get(node.id) ?? []
      const hasChildren = node.children.length > 0 || direct.length > 0
      const isCollapsed = collapsed.has(node.id)
      return <li key={node.id} role="treeitem" aria-expanded={hasChildren ? !isCollapsed : undefined}>
        <div className={css.treeRow} style={{ paddingInlineStart: `${depth * 14 + 6}px` }}>
          {hasChildren
            ? <button type="button" className={css.treeToggle}
              aria-label={`${isCollapsed ? t('organization.expand') : t('organization.collapse')} ${node.name}`}
              onClick={() => { onToggle(node.id) }}>{isCollapsed ? '▸' : '▾'}</button>
            : <span className={css.treeLeaf} aria-hidden="true">·</span>}
          <span className={css.treeLabel} title={node.name}>{node.name}</span>
          <span className={css.treeCount} title={t('organization.memberTotal')}>{node.totalMembers}</span>
        </div>
        {!isCollapsed && hasChildren && <ul className={css.treeGroup} role="group">
          {direct.map(member => <li key={`person-${member.id}`} role="treeitem" aria-selected={selectedMemberId === member.id}>
            <button type="button" className={selectedMemberId === member.id
              ? `${css.memberNode} ${css.memberNodeSelected}` : css.memberNode}
            style={{ paddingInlineStart: `${(depth + 1) * 14 + 24}px` }}
            onClick={() => { onSelectMember(member) }}><OrganizationMemberAvatar key={member.avatarUrl} member={member} />
              <span className={css.memberNodeName}>{member.nickname || member.username}</span>
              {member.roles.length > 0 && <span className={css.memberNodeRole} title={member.roles.join('、')}>
                {member.roles.join('、')}</span>}</button>
          </li>)}
          {node.children.length > 0 && <TreeBranch nodes={node.children} groups={groups} depth={depth + 1}
            collapsed={collapsed} selectedMemberId={selectedMemberId} t={t}
            onToggle={onToggle} onSelectMember={onSelectMember} />}
        </ul>}
      </li>
    })}
  </>
}

/** 渲染完整组织树，并将未分配或部门已失效的人员纳入独立分组。 */
export function OrganizationTree({ nodes, groups, selectedMemberId, t, onSelectMember }: {
  readonly nodes: readonly DepartmentNode[]
  readonly groups: ReadonlyMap<number, readonly OrganizationMember[]>
  readonly selectedMemberId: number | undefined
  readonly t: WorkbenchT
  readonly onSelectMember: (member: OrganizationMember) => void
}) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(() => new Set())
  const toggle = (id: number): void => {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const unassigned = groups.get(0) ?? []
  return <ul className={css.tree} role="tree" aria-label={t('organization.treeLabel')}>
    <TreeBranch nodes={nodes} groups={groups} depth={0} collapsed={collapsed}
      selectedMemberId={selectedMemberId} t={t} onToggle={toggle} onSelectMember={onSelectMember} />
    <li role="treeitem" aria-expanded={!collapsed.has(0)}>
      <div className={css.treeRow}>
        <button type="button" className={css.treeToggle}
          aria-label={`${collapsed.has(0) ? t('organization.expand') : t('organization.collapse')} ${t('organization.unassigned')}`}
          onClick={() => { toggle(0) }}>{collapsed.has(0) ? '▸' : '▾'}</button>
        <span className={css.treeLabel}>{t('organization.unassigned')}</span>
        <span className={css.treeCount}>{unassigned.length}</span>
      </div>
      {!collapsed.has(0) && <ul className={css.treeGroup} role="group">
        {unassigned.map(member => <li key={`unassigned-${member.id}`} role="treeitem"
          aria-selected={selectedMemberId === member.id}>
          <button type="button" className={selectedMemberId === member.id
            ? `${css.memberNode} ${css.memberNodeSelected}` : css.memberNode}
          onClick={() => { onSelectMember(member) }}><OrganizationMemberAvatar key={member.avatarUrl} member={member} />
            <span className={css.memberNodeName}>{member.nickname || member.username}</span>
            {member.roles.length > 0 && <span className={css.memberNodeRole} title={member.roles.join('、')}>
              {member.roles.join('、')}</span>}</button>
        </li>)}
      </ul>}
    </li>
  </ul>
}
