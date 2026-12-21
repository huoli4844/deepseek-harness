/** 组织树办理视图：展示部门层级、折叠展开与选中部门的直属成员，不推算编制数据。 */
import { useCallback, useMemo, useState } from 'react'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrOrgMemberTable } from './HrOrgTables.tsx'
import { membersOfDepartment, orgDepartmentRows, orgPartStatus, visibleOrgRows } from './hr-org-viewmodel.ts'
import type { HrOrgPartState } from './hr-org-model.ts'
import derivedCss from './hr-derived-views.module.css'
import orgCss from './hr-org.module.css'

/**
 * 渲染组织树与部门详情；选择部门后展示本级启用人数与直属成员。
 * @param props - 组织数据块、加载/失败状态、重试回调与选中部门状态。
 * @returns 组织树办理视图。
 */
export function HrOrgTreeView({ organization, loading, failed, reload, selectedDepartmentId, onSelectDepartment,
  collapsedIds, onCollapsedIdsChange }: {
  readonly organization: HrOrgPartState | undefined
  readonly loading: boolean
  readonly failed: boolean
  readonly reload: () => void
  readonly selectedDepartmentId: number | undefined
  readonly onSelectDepartment: (departmentId: number) => void
  readonly collapsedIds?: ReadonlySet<number> | undefined
  readonly onCollapsedIdsChange?: ((value: ReadonlySet<number>) => void) | undefined
}) {
  const [localCollapsed, setLocalCollapsed] = useState<ReadonlySet<number>>(() => new Set())
  const collapsed = collapsedIds ?? localCollapsed
  const tree = organization?.state === 'ready' ? organization.data : undefined
  const rows = useMemo(() => tree === undefined ? [] : orgDepartmentRows(tree), [tree])
  const visible = useMemo(() => visibleOrgRows(rows, collapsed), [rows, collapsed])
  const selected = rows.find(row => row.id === selectedDepartmentId) ?? rows[0]
  const members = useMemo(() => tree !== undefined && selected !== undefined
    ? membersOfDepartment(tree, selected.id) : [], [tree, selected])
  const applyCollapsed = useCallback((next: ReadonlySet<number>) => {
    if (onCollapsedIdsChange !== undefined) onCollapsedIdsChange(next)
    else setLocalCollapsed(next)
  }, [onCollapsedIdsChange])
  const toggle = useCallback((departmentId: number) => {
    const next = new Set(collapsed)
    if (next.has(departmentId)) next.delete(departmentId)
    else next.add(departmentId)
    applyCollapsed(next)
  }, [collapsed, applyCollapsed])
  const expandAll = useCallback(() => { applyCollapsed(new Set()) }, [applyCollapsed])
  const collapseAll = useCallback(() => {
    applyCollapsed(new Set(rows.filter(row => row.childCount > 0).map(row => row.id)))
  }, [rows, applyCollapsed])
  const state = orgPartStatus(loading, failed, organization)
  return <HrDerivedFrame title="组织树" description="按部门层级展示负责人与启用人数；点击部门查看直属成员与下级部门。"
    state={state} reload={reload} loadingText="正在读取组织架构…" deniedText="当前账号没有读取组织架构的权限。">
    {rows.length === 0 ? <p className={derivedCss.message}>暂无组织架构数据。</p> : <div className={orgCss.treeLayout}>
      <section className={orgCss.treePanel} aria-label="部门层级">
        <header className={orgCss.treeHead}>
          <div>
            <strong>部门层级</strong>
            <span>{rows.length} 个部门 · 启用成员 {tree?.stats.active ?? '—'} 人</span>
          </div>
          <div className={orgCss.treeActions}>
            <button type="button" className={derivedCss.actionButton} onClick={expandAll}>展开全部</button>
            <button type="button" className={derivedCss.actionButton} onClick={collapseAll}>收起全部</button>
          </div>
        </header>
        <ul className={orgCss.treeList} aria-label="部门结构">
          {visible.map((row) => {
            const expanded = row.childCount > 0 && !collapsed.has(row.id)
            const isSelected = selected?.id === row.id
            return <li key={row.id}>
              <div className={orgCss.treeRow} data-selected={isSelected}
                style={{ paddingInlineStart: `calc(var(--dsw-space-2, 8px) * ${String(row.depth * 2 + 1)})` }}>
                {row.childCount > 0
                  ? <button type="button" className={orgCss.treeToggle}
                    aria-label={expanded ? `收起${row.name}` : `展开${row.name}`} aria-expanded={expanded}
                    onClick={() => { toggle(row.id) }}>{expanded ? '▾' : '▸'}</button>
                  : <span className={orgCss.treeTogglePlaceholder} aria-hidden />}
                <button type="button" className={orgCss.treeSelect}
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => { onSelectDepartment(row.id) }}>
                  <span className={orgCss.treeName}>{row.name}</span>
                  <span className={orgCss.treeMeta}>
                    {row.leader === '' ? '未填写负责人' : `负责人 ${row.leader}`} · 含下级 {row.activeTotal} 人
                  </span>
                </button>
              </div>
            </li>
          })}
        </ul>
        {tree !== undefined && tree.unassignedCount > 0
          && <p className={derivedCss.hint}>另有 {tree.unassignedCount} 个账号未分配部门，未归入组织树节点。</p>}
      </section>
      <aside className={orgCss.detail} aria-label="部门详情">
        {selected === undefined ? <p className={derivedCss.message}>请选择部门查看详情。</p> : <>
          <header className={orgCss.detailHead}>
            <h2>{selected.name}</h2>
            <p>编码 {selected.code || '—'} · 负责人 {selected.leader || '—'}</p>
          </header>
          <dl className={orgCss.facts}>
            <div><dt>上级部门</dt><dd>{selected.parentName || '—'}</dd></div>
            <div><dt>本级启用人数</dt><dd>{selected.activeDirect} 人</dd></div>
            <div><dt>含下级启用人数</dt><dd>{selected.activeTotal} 人</dd></div>
            <div><dt>下级部门</dt><dd>{selected.childCount} 个</dd></div>
          </dl>
          <section className={orgCss.members} aria-label="部门直属成员">
            <header>
              <h3>直属成员</h3>
              <span>{members.length} 人</span>
            </header>
            {members.length === 0
              ? <p className={derivedCss.message}>该部门暂无直属成员。</p>
              : <HrOrgMemberTable rows={members} />}
          </section>
        </>}
      </aside>
    </div>}
  </HrDerivedFrame>
}
