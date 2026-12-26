/** 组织与编制视图模型：把组织树、成员、岗位、职级投影为总览与表格模型；不访问网络或 React。 */
import type { ArchiveRow, ArchiveSort } from '../../shared/ArchiveTable.tsx'
import type { DepartmentNode, OrganizationTree } from '../business-modules/organization-model.ts'
import type {
  HrOrgDepartmentRow,
  HrOrgFocusItem,
  HrOrgHealthItem,
  HrOrgJobGrade,
  HrOrgMemberRow,
  HrOrgMetricCard,
  HrOrgOverviewModel,
  HrOrgPendingItem,
  HrOrgPosition,
  HrOrgSnapshot,
} from './hr-org-model.ts'

/** 尚无正式接口的组织编制能力；只作 C 类占位，不展示推算值。 */
export const HR_ORG_PENDING: readonly HrOrgPendingItem[] = [
  { id: 'authorized-headcount', label: '核定编制', note: '来源：暂无正式接口' },
  { id: 'vacant-headcount', label: '空缺编制', note: '来源：暂无正式接口' },
  { id: 'org-change-version', label: '组织变更版本', note: '来源：暂无正式接口' },
]

/** 组织与编制视图的数据状态；由容器加载状态与数据块状态合并得到。 */
export type HrOrgViewState = 'loading' | 'ready' | 'denied' | 'failure'

interface HrOrgPartLike {
  readonly state: 'ready' | 'denied' | 'failure'
  readonly data: unknown
}

/**
 * 合并容器加载状态与数据块状态，供视图统一渲染加载、权限与失败提示。
 * @param loading - 是否正在读取。
 * @param failed - 整体读取是否异常失败。
 * @param part - 对应数据块快照。
 * @returns 视图状态。
 */
export function orgPartStatus(loading: boolean, failed: boolean, part: HrOrgPartLike | undefined): HrOrgViewState {
  if (loading) return 'loading'
  if (failed || part === undefined) return 'failure'
  if (part.state === 'ready') return 'ready'
  return part.state === 'denied' ? 'denied' : 'failure'
}

function failureHint(source: string, state: 'denied' | 'failure'): string {
  return state === 'denied' ? `权限受限 · 来源：${source}` : `读取失败 · 来源：${source}`
}

function activeMembersByDepartment(tree: OrganizationTree): ReadonlyMap<number, number> {
  const counts = new Map<number, number>()
  for (const member of tree.members) {
    if (member.status !== 1 || member.departmentId <= 0) continue
    counts.set(member.departmentId, (counts.get(member.departmentId) ?? 0) + 1)
  }
  return counts
}

/**
 * 把部门树拉平为带层级与启用人数的汇总行；启用人数只统计状态为启用的账号。
 * @param tree - 组织树快照。
 * @returns 按树的先序顺序排列的部门行。
 */
export function orgDepartmentRows(tree: OrganizationTree): readonly HrOrgDepartmentRow[] {
  const activeDirect = activeMembersByDepartment(tree)
  const activeTotal = new Map<number, number>()
  const totalOf = (node: DepartmentNode): number => {
    const total = (activeDirect.get(node.id) ?? 0) + node.children.reduce((sum, child) => sum + totalOf(child), 0)
    activeTotal.set(node.id, total)
    return total
  }
  for (const node of tree.departments) totalOf(node)
  const rows: HrOrgDepartmentRow[] = []
  const walk = (nodes: readonly DepartmentNode[], depth: number, parentName: string): void => {
    for (const node of nodes) {
      rows.push({
        id: node.id,
        name: node.name || `部门 #${String(node.id)}`,
        code: node.code,
        leader: node.leader,
        parentId: node.parentId,
        parentName,
        childCount: node.children.length,
        activeDirect: activeDirect.get(node.id) ?? 0,
        activeTotal: activeTotal.get(node.id) ?? 0,
        depth,
      })
      walk(node.children, depth + 1, node.name || `部门 #${String(node.id)}`)
    }
  }
  walk(tree.departments, 0, '')
  return rows
}

/**
 * 按折叠集合过滤可见部门行；折叠节点只隐藏其后代，节点本身保持可见。
 * @param rows - 拉平后的部门行。
 * @param collapsed - 已折叠的部门标识集合。
 * @returns 当前可见的部门行。
 */
export function visibleOrgRows(rows: readonly HrOrgDepartmentRow[],
  collapsed: ReadonlySet<number>): readonly HrOrgDepartmentRow[] {
  const hidden = new Set<number>()
  for (const row of rows) {
    const parentHidden = row.parentId !== 0
      && (hidden.has(row.parentId) || collapsed.has(row.parentId))
    if (parentHidden) hidden.add(row.id)
  }
  return rows.filter(row => !hidden.has(row.id))
}

/**
 * 汇总某部门的直属成员展示行；不包含下级部门成员。
 * @param tree - 组织树快照。
 * @param departmentId - 部门标识。
 * @returns 按启用状态与姓名排序的直属成员。
 */
export function membersOfDepartment(tree: OrganizationTree, departmentId: number): readonly HrOrgMemberRow[] {
  return tree.members.filter(member => member.departmentId === departmentId).map((member): HrOrgMemberRow => {
    const name = member.nickname.trim() || member.username || `用户 #${String(member.id)}`
    const active = member.status === 1
    const created = /^\d{4}-\d{2}-\d{2}/u.test(member.createdAt) ? member.createdAt.slice(0, 10) : undefined
    return {
      id: member.id,
      name,
      username: member.username,
      roles: member.roles.length > 0 ? member.roles.join('、') : '未分配角色',
      statusLabel: active ? '启用账号' : '停用账号',
      statusTone: active ? 'success' : 'muted',
      created,
    }
  }).sort((left, right) => {
    const activeOrder = Number(right.statusTone === 'success') - Number(left.statusTone === 'success')
    return activeOrder !== 0 ? activeOrder : left.name.localeCompare(right.name, 'zh-CN')
  })
}

function describedCount(items: readonly { readonly description: string }[]): number {
  return items.filter(item => item.description.trim() !== '').length
}

function kpiNote(ready: boolean, source: string, state: 'denied' | 'failure', detail: string): string {
  return ready ? `${detail} · 来源：${source}` : failureHint(source, state)
}

/**
 * 构造组织与编制总览：真实目录生成指标与关注项，编制类能力保留待接入占位。
 * @param snapshot - 组织与编制数据快照。
 * @returns 总览指标、一级部门、关注项与部分目录不可用标记。
 */
export function orgOverview(snapshot: HrOrgSnapshot): HrOrgOverviewModel {
  const tree = snapshot.organization.state === 'ready' ? snapshot.organization.data : undefined
  const positions = snapshot.positions.state === 'ready' ? snapshot.positions.data : undefined
  const jobGrades = snapshot.jobGrades.state === 'ready' ? snapshot.jobGrades.data : undefined
  const rows = tree === undefined ? undefined : orgDepartmentRows(tree)
  const topDepartments = rows?.filter(row => row.depth === 0) ?? []
  const positionsDescribed = positions === undefined ? undefined : describedCount(positions)
  const gradesDescribed = jobGrades === undefined ? undefined : describedCount(jobGrades)
  const orgState = snapshot.organization.state === 'ready' ? 'failure' : snapshot.organization.state
  const positionState = snapshot.positions.state === 'ready' ? 'failure' : snapshot.positions.state
  const gradeState = snapshot.jobGrades.state === 'ready' ? 'failure' : snapshot.jobGrades.state
  const kpis: readonly HrOrgMetricCard[] = [
    {
      id: 'departments',
      label: '部门数',
      value: rows === undefined ? '— — —' : String(rows.length),
      note: kpiNote(rows !== undefined, '组织架构', orgState, `含一级部门 ${String(topDepartments.length)} 个`),
      tone: rows === undefined ? 'warn' : 'accent',
    },
    {
      id: 'members',
      label: '启用成员',
      value: tree === undefined ? '— — —' : String(tree.stats.active),
      note: kpiNote(tree !== undefined, '组织成员', orgState,
        `停用账号 ${String(tree?.stats.inactive ?? 0)} 个 · 未分配部门 ${String(tree?.unassignedCount ?? 0)} 人`),
      tone: tree === undefined ? 'warn' : 'accent',
    },
    {
      id: 'positions',
      label: '标准岗位',
      value: positions === undefined ? '— — —' : String(positions.length),
      note: positions === undefined
        ? failureHint('岗位目录', positionState)
        : (positions.length === 0 ? '目录为空 · 来源：岗位目录'
          : `有职责说明 ${String(positionsDescribed ?? 0)} 个 · 来源：岗位目录`),
      tone: positions === undefined ? 'warn' : 'accent',
    },
    {
      id: 'job-grades',
      label: '职级数',
      value: jobGrades === undefined ? '— — —' : String(jobGrades.length),
      note: jobGrades === undefined
        ? failureHint('职级目录', gradeState)
        : (jobGrades.length === 0 ? '目录为空 · 来源：职级目录'
          : `有职级说明 ${String(gradesDescribed ?? 0)} 个 · 来源：职级目录`),
      tone: jobGrades === undefined ? 'warn' : 'accent',
    },
  ]
  const focuses: HrOrgFocusItem[] = []
  if (tree !== undefined) {
    focuses.push({
      key: 'unassigned', label: '未分配部门', value: `${String(tree.unassignedCount)} 人`,
      note: '账号未关联部门时不参与部门启用人数统计。',
      tone: tree.unassignedCount > 0 ? 'warn' : 'neutral', actionLabel: '查看组织树', target: 'org-tree',
    })
    focuses.push({
      key: 'inactive', label: '停用账号', value: `${String(tree.stats.inactive)} 个`,
      note: '停用账号不计入部门启用人数。',
      tone: 'neutral', actionLabel: '查看组织树', target: 'org-tree',
    })
  }
  if (positions !== undefined) {
    const missing = positions.length - (positionsDescribed ?? 0)
    focuses.push({
      key: 'position-description', label: '岗位职责说明待补充', value: `${String(missing)} 个`,
      note: missing > 0 ? '标准岗位未填写职责说明，岗位说明不完整。' : '全部标准岗位均已填写职责说明。',
      tone: missing > 0 ? 'warn' : 'neutral', actionLabel: '查看岗位与职级', target: 'org-catalog',
    })
  }
  if (jobGrades !== undefined) {
    const missing = jobGrades.length - (gradesDescribed ?? 0)
    focuses.push({
      key: 'grade-description', label: '职级说明待补充', value: `${String(missing)} 个`,
      note: missing > 0 ? '职级目录存在未填写说明的职级。' : '全部职级均已填写说明。',
      tone: missing > 0 ? 'warn' : 'neutral', actionLabel: '查看岗位与职级', target: 'org-catalog',
    })
  }
  const departmentNotice = tree !== undefined
    ? (topDepartments.length === 0 ? '暂无可展示的部门数据。' : '')
    : (snapshot.organization.state === 'denied' ? '当前账号没有读取组织架构的权限。' : '组织架构读取失败，请刷新重试。')
  const health: readonly HrOrgHealthItem[] = rows === undefined || rows.length === 0 || tree === undefined ? [] : (() => {
    const depth = Math.max(...rows.map(row => row.depth)) + 1
    const activeAssigned = tree.members.filter(member => member.status === 1 && member.departmentId > 0).length
    const average = (activeAssigned / rows.length).toFixed(1)
    const largest = topDepartments.reduce<HrOrgDepartmentRow | undefined>(
      (best, row) => best === undefined || row.activeTotal > best.activeTotal ? row : best, undefined)
    const unassignedRatio = tree.stats.active > 0
      ? `${(tree.unassignedCount / tree.stats.active * 100).toFixed(1)}%` : '— — —'
    return [
      { id: 'depth', label: '组织层级', value: `${String(depth)} 层`, note: '按组织树最大层级计算 · 来源：组织架构' },
      { id: 'average', label: '部门平均启用人数', value: `${average} 人`, note: '已分配部门的启用账号 / 部门总数' },
      { id: 'largest', label: '最大一级部门', value: largest?.name ?? '— — —',
        note: largest === undefined ? '暂无一级部门' : `含下级启用 ${String(largest.activeTotal)} 人 · 来源：组织架构` },
      { id: 'unassigned-ratio', label: '未分配部门比例', value: unassignedRatio,
        note: '未分配部门启用账号 / 全部启用账号' },
    ]
  })()
  return {
    kpis,
    topDepartments,
    health,
    departmentNotice,
    focuses,
    partialUnavailable: snapshot.organization.state !== 'ready'
      || snapshot.positions.state !== 'ready' || snapshot.jobGrades.state !== 'ready',
  }
}

/**
 * 切换表格排序：同一列在升序与降序间切换，新列从升序开始。
 * @param previous - 原排序。
 * @param key - 点击的列标识。
 * @returns 新的排序状态。
 */
export function toggleOrgSort(previous: ArchiveSort | undefined, key: string): ArchiveSort {
  return { key, direction: previous?.key === key && previous.direction === 'asc' ? 'desc' : 'asc' }
}

function textCompare(left: string | undefined, right: string | undefined): number {
  return (left ?? '').localeCompare(right ?? '', 'zh-CN', { numeric: true })
}

function numberCompare(left: number | undefined, right: number | undefined): number {
  if (left === undefined && right === undefined) return 0
  if (left === undefined) return 1
  if (right === undefined) return -1
  return left - right
}

/**
 * 把一级部门汇总行转换为可排序表格行。
 * @param rows - 部门汇总行。
 * @param sort - 当前排序。
 * @returns 表格行。
 */
export function orgDepartmentTableRows(rows: readonly HrOrgDepartmentRow[], sort: ArchiveSort): readonly ArchiveRow[] {
  const direction = sort.direction === 'asc' ? 1 : -1
  return [...rows].sort((left, right) => {
    const compare = sort.key === 'leader' ? textCompare(left.leader, right.leader)
      : sort.key === 'code' ? textCompare(left.code, right.code)
        : sort.key === 'activeDirect' ? numberCompare(left.activeDirect, right.activeDirect)
          : sort.key === 'activeTotal' ? numberCompare(left.activeTotal, right.activeTotal)
            : sort.key === 'childCount' ? numberCompare(left.childCount, right.childCount)
              : textCompare(left.name, right.name)
    return compare * direction
  }).map(row => ({
    key: row.id,
    cells: {
      name: row.name,
      leader: row.leader || undefined,
      code: row.code || undefined,
      activeDirect: row.activeDirect,
      activeTotal: row.activeTotal,
      childCount: row.childCount,
    },
  }))
}

/**
 * 把部门直属成员转换为可排序表格行。
 * @param rows - 成员展示行。
 * @param sort - 当前排序。
 * @returns 表格行。
 */
export function orgMemberTableRows(rows: readonly HrOrgMemberRow[], sort: ArchiveSort): readonly ArchiveRow[] {
  const direction = sort.direction === 'asc' ? 1 : -1
  return [...rows].sort((left, right) => {
    const compare = sort.key === 'username' ? textCompare(left.username, right.username)
      : sort.key === 'roles' ? textCompare(left.roles, right.roles)
        : sort.key === 'status' ? textCompare(left.statusLabel, right.statusLabel)
          : sort.key === 'created' ? textCompare(left.created, right.created)
            : textCompare(left.name, right.name)
    return compare * direction
  }).map(row => ({
    key: row.id,
    cells: {
      name: row.name,
      username: row.username || undefined,
      roles: row.roles,
      status: { text: row.statusLabel, tone: row.statusTone },
      created: row.created,
    },
  }))
}

/**
 * 把标准岗位转换为可排序表格行。
 * @param positions - 岗位条目。
 * @param sort - 当前排序。
 * @returns 表格行。
 */
export function orgPositionTableRows(positions: readonly HrOrgPosition[], sort: ArchiveSort): readonly ArchiveRow[] {
  const direction = sort.direction === 'asc' ? 1 : -1
  return [...positions].sort((left, right) => {
    const compare = sort.key === 'code' ? textCompare(left.code, right.code)
      : sort.key === 'sequence' ? textCompare(left.sequence, right.sequence)
        : sort.key === 'description' ? textCompare(left.description, right.description)
          : textCompare(left.name, right.name)
    return compare * direction
  }).map(position => ({
    key: position.id,
    cells: {
      name: position.name,
      code: position.code || undefined,
      sequence: position.sequence || undefined,
      description: position.description || undefined,
    },
  }))
}

/**
 * 把职级目录转换为可排序表格行；缺少等级顺序时保留空值占位。
 * @param grades - 职级条目。
 * @param sort - 当前排序。
 * @returns 表格行。
 */
export function orgJobGradeTableRows(grades: readonly HrOrgJobGrade[], sort: ArchiveSort): readonly ArchiveRow[] {
  const direction = sort.direction === 'asc' ? 1 : -1
  return [...grades].sort((left, right) => {
    const compare = sort.key === 'code' ? textCompare(left.code, right.code)
      : sort.key === 'rankOrder' ? numberCompare(left.rankOrder, right.rankOrder)
        : sort.key === 'description' ? textCompare(left.description, right.description)
          : textCompare(left.name, right.name)
    return compare * direction
  }).map(grade => ({
    key: grade.id,
    cells: {
      name: grade.name,
      code: grade.code || undefined,
      rankOrder: grade.rankOrder,
      description: grade.description || undefined,
    },
  }))
}

/** 岗位或职级目录的说明统计，供目录视图展示总数与有说明数量。 */
export interface HrOrgCatalogSummary {
  readonly total: number
  readonly described: number
  readonly missing: number
}

/**
 * 统计目录条目总数与已填写说明的数量。
 * @param items - 带说明字段的目录条目。
 * @returns 总数、有说明数量与缺失数量。
 */
export function catalogSummary(items: readonly { readonly description: string }[]): HrOrgCatalogSummary {
  const described = describedCount(items)
  return { total: items.length, described, missing: items.length - described }
}
