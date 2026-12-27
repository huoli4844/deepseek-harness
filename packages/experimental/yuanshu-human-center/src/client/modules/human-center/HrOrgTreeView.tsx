/** 组织树办理视图：展示部门层级与未分配部门成员，支持拖动或右键调整成员所属部门。 */
import { useCallback, useMemo, useState } from 'react'
import type { DragEvent, HTMLAttributes, MouseEvent } from 'react'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrOrgDepartmentPicker } from './HrOrgDepartmentPicker.tsx'
import { HrOrgMemberTable } from './HrOrgTables.tsx'
import { membersOfDepartment, orgDepartmentRows, orgPartStatus, visibleOrgRows } from './hr-org-viewmodel.ts'
import type { HrOrgDepartmentRow, HrOrgPartState } from './hr-org-model.ts'
import type { OrganizationMember } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import derivedCss from './hr-derived-views.module.css'
import orgCss from './hr-org.module.css'

const UNASSIGNED_ID = 0

function memberName(member: OrganizationMember): string {
  return member.nickname.trim() || member.username || `用户 #${String(member.id)}`
}

/**
 * 渲染组织树与部门详情；未分配部门作为独立节点展示，成员可拖到部门或右键选择目标部门。
 * @param props - 组织数据块、加载/失败状态、刷新回调、选中部门状态与成员调整回调。
 * @returns 组织树办理视图。
 */
export function HrOrgTreeView({ organization, loading, failed, reload, selectedDepartmentId, onSelectDepartment,
  collapsedIds, onCollapsedIdsChange, onMoveMember }: {
  readonly organization: HrOrgPartState | undefined
  readonly loading: boolean
  readonly failed: boolean
  readonly reload: () => void
  readonly selectedDepartmentId: number | undefined
  readonly onSelectDepartment: (departmentId: number) => void
  readonly collapsedIds?: ReadonlySet<number> | undefined
  readonly onCollapsedIdsChange?: ((value: ReadonlySet<number>) => void) | undefined
  /** 调整成员所属部门；提交成功后由上层更新组织树快照。 */
  readonly onMoveMember?: ((memberId: number, departmentId: number) => Promise<void>) | undefined
}) {
  const [localCollapsed, setLocalCollapsed] = useState<ReadonlySet<number> | undefined>(undefined)
  const [query, setQuery] = useState('')
  const [draggingId, setDraggingId] = useState<number>()
  const [dropTargetId, setDropTargetId] = useState<number>()
  const [pickerMemberId, setPickerMemberId] = useState<number>()
  const [movingId, setMovingId] = useState<number>()
  const [notice, setNotice] = useState<string>()
  const [moveError, setMoveError] = useState<string>()
  const tree = organization?.state === 'ready' ? organization.data : undefined
  const rows = useMemo(() => tree === undefined ? [] : orgDepartmentRows(tree), [tree])
  // 默认只展开一级部门，其余层级折叠，避免几十个部门一次铺满。
  const defaultCollapsed = useMemo(() => new Set(rows.filter(row => row.childCount > 0).map(row => row.id)), [rows])
  const collapsed = collapsedIds ?? localCollapsed ?? defaultCollapsed
  const visible = useMemo(() => visibleOrgRows(rows, collapsed), [rows, collapsed])
  const keyword = query.trim().toLowerCase()
  const matchedRows = useMemo(() => keyword === '' ? visible
    : rows.filter(row => row.name.toLowerCase().includes(keyword) || row.code.toLowerCase().includes(keyword)
      || row.parentName.toLowerCase().includes(keyword)), [rows, visible, keyword])
  const unassignedMembers = useMemo(() => tree === undefined ? []
    : tree.members.filter(member => member.departmentId === UNASSIGNED_ID), [tree])
  const unassignedRow = useMemo<HrOrgDepartmentRow | undefined>(() => {
    if (tree === undefined) return undefined
    const active = unassignedMembers.filter(member => member.status === 1).length
    return {
      id: UNASSIGNED_ID, name: '未分配部门', code: '', leader: '', parentId: 0, parentName: '',
      childCount: 0, activeDirect: active, activeTotal: active, depth: 0,
    }
  }, [tree, unassignedMembers])
  const selected = selectedDepartmentId === UNASSIGNED_ID ? unassignedRow
    : rows.find(row => row.id === selectedDepartmentId) ?? rows[0]
  const members = useMemo(() => tree !== undefined && selected !== undefined
    ? membersOfDepartment(tree, selected.id) : [], [tree, selected])
  const canMove = onMoveMember !== undefined && tree !== undefined
  const memberById = useMemo(() => {
    const map = new Map<number, OrganizationMember>()
    for (const member of tree?.members ?? []) map.set(member.id, member)
    return map
  }, [tree])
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
  const selectDepartment = useCallback((departmentId: number) => {
    setNotice(undefined)
    setMoveError(undefined)
    onSelectDepartment(departmentId)
  }, [onSelectDepartment])
  const openPicker = useCallback((memberId: number) => {
    setNotice(undefined)
    setMoveError(undefined)
    setPickerMemberId(memberId)
  }, [])
  const closePicker = useCallback(() => {
    if (movingId !== undefined) return
    setPickerMemberId(undefined)
    setMoveError(undefined)
  }, [movingId])
  const performMove = useCallback(async (memberId: number, departmentId: number, departmentName: string) => {
    const member = memberById.get(memberId)
    if (onMoveMember === undefined || member === undefined || movingId !== undefined) return
    if (member.departmentId === departmentId) return
    setNotice(undefined)
    setMoveError(undefined)
    setMovingId(memberId)
    try {
      await onMoveMember(memberId, departmentId)
      setNotice(`已将「${memberName(member)}」调整到「${departmentName}」。`)
      setPickerMemberId(undefined)
    } catch (error) {
      setMoveError(error instanceof Error && error.message.trim() !== ''
        ? error.message : '调整部门失败，请稍后重试。')
    } finally {
      setMovingId(undefined)
    }
  }, [memberById, movingId, onMoveMember])
  const handleDragStart = useCallback((event: DragEvent<HTMLTableRowElement>, memberId: number) => {
    if (!canMove || movingId !== undefined) return
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(memberId))
    setDraggingId(memberId)
    setNotice(undefined)
    setMoveError(undefined)
  }, [canMove, movingId])
  const handleDragEnd = useCallback(() => {
    setDraggingId(undefined)
    setDropTargetId(undefined)
  }, [])
  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>, departmentId: number) => {
    if (!canMove || draggingId === undefined) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    if (dropTargetId !== departmentId) setDropTargetId(departmentId)
  }, [canMove, draggingId, dropTargetId])
  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    const next = event.relatedTarget
    if (next instanceof Node && event.currentTarget.contains(next)) return
    setDropTargetId(undefined)
  }, [])
  const handleDrop = useCallback((event: DragEvent<HTMLDivElement>, row: HrOrgDepartmentRow) => {
    if (!canMove) return
    event.preventDefault()
    const raw = event.dataTransfer.getData('text/plain')
    const memberId = Number(raw === '' ? draggingId : raw)
    setDraggingId(undefined)
    setDropTargetId(undefined)
    if (!Number.isSafeInteger(memberId)) return
    void performMove(memberId, row.id, row.name)
  }, [canMove, draggingId, performMove])
  const rowProps = useCallback((memberId: number): HTMLAttributes<HTMLTableRowElement> => ({
    className: draggingId === memberId ? orgCss.memberRowDragging : undefined,
    draggable: canMove && movingId === undefined,
    onDragStart: (event) => { handleDragStart(event, memberId) },
    onDragEnd: handleDragEnd,
    onContextMenu: (event: MouseEvent<HTMLTableRowElement>) => {
      if (!canMove || movingId !== undefined) return
      event.preventDefault()
      openPicker(memberId)
    },
  }), [canMove, draggingId, handleDragEnd, handleDragStart, movingId, openPicker])
  const pickMember = useCallback((row: HrOrgDepartmentRow) => {
    if (pickerMemberId === undefined) return
    void performMove(pickerMemberId, row.id, row.name)
  }, [performMove, pickerMemberId])
  const pickerMember = pickerMemberId === undefined ? undefined : memberById.get(pickerMemberId)
  const currentDepartmentId = pickerMember?.departmentId ?? UNASSIGNED_ID
  const currentDepartmentName = currentDepartmentId === UNASSIGNED_ID ? '未分配部门'
    : rows.find(row => row.id === currentDepartmentId)?.name ?? `部门 #${String(currentDepartmentId)}`
  const showUnassigned = tree !== undefined && (keyword === '' || '未分配部门'.includes(keyword))
  const state = orgPartStatus(loading, failed, organization)
  return <HrDerivedFrame title="组织树" description="按部门层级展示负责人与启用人数；点击部门查看直属成员，成员可拖到部门或右键调整归属。"
    state={state} reload={reload} loadingText="正在读取组织架构…" deniedText="当前账号没有读取组织架构的权限。">
    {rows.length === 0 && unassignedMembers.length === 0
      ? <p className={derivedCss.message}>暂无组织架构数据。</p>
      : <div className={orgCss.treeLayout}>
        <section className={orgCss.treePanel} aria-label="部门层级">
          <header className={orgCss.treeHead}>
            <div>
              <strong>部门层级</strong>
              <span>{rows.length} 个部门 · 启用成员 {tree?.stats.active ?? '—'} 人 · 未分配 {unassignedMembers.length} 人</span>
            </div>
            <div className={orgCss.treeActions}>
              <button type="button" className={derivedCss.actionButton} onClick={expandAll}>展开全部</button>
              <button type="button" className={derivedCss.actionButton} onClick={collapseAll}>收起全部</button>
            </div>
          </header>
          <input className={orgCss.treeSearch} type="search" aria-label="搜索部门" placeholder="搜索部门名称或编码"
            value={query} onChange={(event) => { setQuery(event.target.value) }} />
          {keyword !== '' && <span className={orgCss.treeSearchCount}>匹配 {matchedRows.length} 个部门</span>}
          <ul className={orgCss.treeList} aria-label="部门结构">
            {showUnassigned && <li>
              <div className={orgCss.treeRow} data-selected={selected?.id === UNASSIGNED_ID}
                data-unassigned="true">
                <span className={orgCss.treeTogglePlaceholder} aria-hidden />
                <button type="button" className={orgCss.treeSelect}
                  aria-current={selected?.id === UNASSIGNED_ID ? 'true' : undefined}
                  onClick={() => { selectDepartment(UNASSIGNED_ID) }}>
                  <span className={orgCss.treeName}>未分配部门</span>
                  <span className={orgCss.treeMeta}>{unassignedMembers.length} 人 · 未关联部门账号</span>
                </button>
              </div>
            </li>}
            {matchedRows.map((row) => {
              const expanded = row.childCount > 0 && !collapsed.has(row.id)
              const isSelected = selected?.id === row.id
              return <li key={row.id}>
                <div className={orgCss.treeRow} data-selected={isSelected}
                  data-drop-target={dropTargetId === row.id ? 'true' : undefined}
                  style={{ paddingInlineStart: `calc(var(--dsw-space-2, 8px) * ${String(row.depth * 2 + 1)})` }}
                  onDragOver={canMove ? (event) => { handleDragOver(event, row.id) } : undefined}
                  onDragLeave={canMove ? handleDragLeave : undefined}
                  onDrop={canMove ? (event) => { handleDrop(event, row) } : undefined}>
                  {row.childCount > 0
                    ? <button type="button" className={orgCss.treeToggle}
                      aria-label={expanded ? `收起${row.name}` : `展开${row.name}`} aria-expanded={expanded}
                      onClick={() => { toggle(row.id) }}>{expanded ? '▾' : '▸'}</button>
                    : <span className={orgCss.treeTogglePlaceholder} aria-hidden />}
                  <button type="button" className={orgCss.treeSelect}
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => { selectDepartment(row.id) }}>
                    <span className={orgCss.treeName}>{row.name}</span>
                    <span className={orgCss.treeMeta}>
                      {row.leader === '' ? '未填写负责人' : `负责人 ${row.leader}`} · 含下级 {row.activeTotal} 人
                    </span>
                  </button>
                </div>
              </li>
            })}
          </ul>
          {canMove && <p className={derivedCss.hint}>可直接拖动右侧成员到左侧部门，或右键成员、点击“调整部门”选择目标部门。</p>}
        </section>
        <aside className={orgCss.detail} aria-label="部门详情">
          {selected === undefined ? <p className={derivedCss.message}>请选择部门查看详情。</p> : <>
            <header className={orgCss.detailHead}>
              <h2>{selected.name}</h2>
              <p>{selected.id === UNASSIGNED_ID
                ? '未关联部门的账号；请为成员选择归属部门。'
                : `编码 ${selected.code || '—'} · 负责人 ${selected.leader || '—'}`}</p>
            </header>
            <dl className={orgCss.facts}>
              <div><dt>上级部门</dt><dd>{selected.parentName || '—'}</dd></div>
              <div><dt>本级启用人数</dt><dd>{selected.activeDirect} 人</dd></div>
              <div><dt>含下级启用人数</dt><dd>{selected.activeTotal} 人</dd></div>
              <div><dt>下级部门</dt><dd>{selected.childCount} 个</dd></div>
            </dl>
            {notice !== undefined && <p className={orgCss.notice} role="status">{notice}</p>}
            {moveError !== undefined && pickerMember === undefined
              && <p className={orgCss.moveError} role="alert">{moveError}</p>}
            <section className={orgCss.members} aria-label="部门直属成员">
              <header>
                <h3>{selected.id === UNASSIGNED_ID ? '未分配成员' : '直属成员'}</h3>
                <span>{members.length} 人</span>
              </header>
              {members.length === 0
                ? <p className={derivedCss.message}>{selected.id === UNASSIGNED_ID
                  ? '当前没有未分配部门的账号。' : '该部门暂无直属成员。'}</p>
                : <HrOrgMemberTable rows={members} onAdjust={canMove ? openPicker : undefined}
                  rowProps={canMove ? rowProps : undefined}
                  resetKey={selected.id === UNASSIGNED_ID ? 'unassigned' : String(selected.id)} />}
            </section>
          </>}
        </aside>
      </div>}
    {pickerMember !== undefined && <HrOrgDepartmentPicker memberName={memberName(pickerMember)}
      currentDepartmentId={currentDepartmentId} currentDepartmentName={currentDepartmentName}
      departments={rows} moving={movingId !== undefined} error={moveError}
      onPick={pickMember} onClose={closePicker} />}
  </HrDerivedFrame>
}
