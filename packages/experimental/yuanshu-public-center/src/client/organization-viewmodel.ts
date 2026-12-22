/**
 * 组织架构视图模型：部门树列表、选中部门信息、成员列表与分页窗口。
 *
 * 纯函数，不依赖 React、网络或展示组件；部门与成员来源状态分别保留，
 * 成员列表直接消费后台分页与关键词检索结果，不在前端伪造总数或筛选结果。
 */
import type { FieldModel, SectionLoad, SectionState } from './model.ts'
import type { RawDepartment, RawMemberPage, RawOrganizationMember } from './organization-model.ts'
import { fieldOf } from './viewmodel-utils.ts'

/** 成员列表每页条数，按列表交互规范固定为 10。 */
export const ORGANIZATION_PAGE_SIZE = 10

/** 分页组件每次最多显示的页码数量。 */
const MAX_VISIBLE_PAGES = 10

/** 业务来源展示名，避免在页面暴露请求地址。 */
const SOURCES = {
  departments: '组织部门树',
  counts: '组织成员统计',
  members: '组织成员列表',
} as const

/** 视图模型输入：容器保存各区域加载结果、选中部门与已提交关键词后传入。 */
export interface OrganizationViewModelInput {
  readonly departments: SectionLoad<readonly RawDepartment[]>
  readonly counts: SectionLoad<ReadonlyMap<number, number>>
  readonly members: SectionLoad<RawMemberPage>
  readonly selectedDepartmentId: number | undefined
  readonly keyword: string
}

/** 部门树列表行；depth 用于缩进展示层级，parentId 与 hasChildren 用于折叠树渲染，totalCount 含全部下级部门成员。 */
export interface DepartmentRowModel {
  readonly id: number
  readonly name: string
  readonly depth: number
  readonly parentId: number
  readonly hasChildren: boolean
  readonly totalCount: string | undefined
}

/** 选中部门信息模型。 */
export interface SelectedDepartmentModel {
  readonly id: number
  readonly name: string
  readonly parentName: string | undefined
  readonly leader: FieldModel
  readonly directMembers: FieldModel
}

/** 成员列表行模型。 */
export interface MemberRowModel {
  readonly id: number
  readonly displayName: string
  readonly username: string | undefined
  readonly departmentName: string
  readonly rolesLabel: string
  readonly statusLabel: string
}

/** 成员列表展示模型。 */
export interface OrganizationMembersModel {
  readonly state: SectionState
  readonly keyword: string
  readonly page: number
  readonly pageSize: number
  readonly total: number
  readonly pageCount: number
  readonly pages: readonly number[]
  readonly rows: readonly MemberRowModel[]
  readonly placeholder: FieldModel
  readonly note: string
}

/** 组织架构完整视图模型。 */
export interface OrganizationViewModel {
  readonly departments: {
    readonly state: SectionState
    readonly rows: readonly DepartmentRowModel[]
    readonly placeholder: FieldModel
  }
  readonly selected: {
    readonly department: SelectedDepartmentModel | undefined
    readonly countsState: SectionState
    readonly placeholder: FieldModel
  }
  readonly members: OrganizationMembersModel
  readonly readOnlyNote: string
}

/** 把成员状态数值转为展示文本；未定义或未识别值保持占位。 */
function statusLabel(status: number | undefined): string {
  if (status === 1) return '启用'
  if (status === 0) return '停用'
  return '— — —'
}

/** 深度优先展开部门树，保留层级深度。 */
function flattenDepartments(
  nodes: readonly RawDepartment[],
  depth = 0,
): readonly { readonly node: RawDepartment; readonly depth: number }[] {
  const rows: { readonly node: RawDepartment; readonly depth: number }[] = []
  for (const node of nodes) {
    rows.push({ node, depth })
    rows.push(...flattenDepartments(node.children, depth + 1))
  }
  return rows
}

/**
 * 计算分页组件展示的页码窗口：每次最多 10 个页码，随当前页按每 10 页一组切换。
 * @param page - 当前页（从 1 开始）。
 * @param pageCount - 总页数。
 * @returns 收敛后的当前页与可点击页码列表。
 */
export function paginationWindow(page: number, pageCount: number): {
  readonly page: number
  readonly pages: readonly number[]
} {
  const count = Math.max(1, Number.isFinite(pageCount) ? Math.floor(pageCount) : 1)
  const current = Math.min(Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1), count)
  const start = Math.floor((current - 1) / MAX_VISIBLE_PAGES) * MAX_VISIBLE_PAGES + 1
  const end = Math.min(start + MAX_VISIBLE_PAGES - 1, count)
  const pages: number[] = []
  for (let index = start; index <= end; index += 1) pages.push(index)
  return { page: current, pages }
}

/** 按部门树汇总每个部门及其全部下级部门的成员数量。 */
function subtreeMemberCounts(
  nodes: readonly RawDepartment[],
  counts: ReadonlyMap<number, number>,
): ReadonlyMap<number, number> {
  const totals = new Map<number, number>()
  const walk = (node: RawDepartment): number => {
    const direct = counts.get(node.id) ?? 0
    const total = direct + node.children.reduce((sum, child) => sum + walk(child), 0)
    totals.set(node.id, total)
    return total
  }
  for (const node of nodes) walk(node)
  return totals
}

/** 构造部门树行与部门名称映射。 */
function buildDepartments(
  input: OrganizationViewModelInput,
): {
  readonly rows: readonly DepartmentRowModel[]
  readonly names: ReadonlyMap<number, string>
  readonly nodes: ReadonlyMap<number, RawDepartment>
  readonly state: SectionState
} {
  const state = input.departments.state
  if (input.departments.state !== 'ready') {
    return { rows: [], names: new Map(), nodes: new Map(), state }
  }
  const nameMap = new Map<number, string>()
  const nodeMap = new Map<number, RawDepartment>()
  const totals = input.counts.state === 'ready'
    ? subtreeMemberCounts(input.departments.data, input.counts.data)
    : undefined
  const rows: DepartmentRowModel[] = []
  for (const entry of flattenDepartments(input.departments.data)) {
    const { node, depth } = entry
    nameMap.set(node.id, node.name)
    nodeMap.set(node.id, node)
    const total = totals === undefined ? undefined : totals.get(node.id) ?? 0
    rows.push({
      id: node.id,
      name: node.name.trim() === '' ? `部门 #${node.id}` : node.name,
      depth,
      parentId: node.parentId,
      hasChildren: node.children.length > 0,
      totalCount: total === undefined ? undefined : `${total} 人`,
    })
  }
  return { rows, names: nameMap, nodes: nodeMap, state }
}

/** 构造选中部门信息。 */
function buildSelectedDepartment(
  input: OrganizationViewModelInput,
  departmentData: ReturnType<typeof buildDepartments>,
): { readonly department: SelectedDepartmentModel | undefined; readonly countsState: SectionState } {
  const countsState = input.counts.state
  const targetId = input.selectedDepartmentId !== undefined && departmentData.nodes.has(input.selectedDepartmentId)
    ? input.selectedDepartmentId
    : departmentData.rows[0]?.id
  if (targetId === undefined) return { department: undefined, countsState }
  const node = departmentData.nodes.get(targetId)
  if (node === undefined) return { department: undefined, countsState }
  const count = input.counts.state === 'ready' ? input.counts.data.get(node.id) ?? 0 : undefined
  const parentName = node.parentId > 0 ? departmentData.names.get(node.parentId) : undefined
  return {
    countsState,
    department: {
      id: node.id,
      name: node.name.trim() === '' ? `部门 #${node.id}` : node.name,
      parentName,
      leader: fieldOf(node.leader, SOURCES.departments),
      directMembers: fieldOf(count === undefined ? undefined : `${count} 人`, SOURCES.counts),
    },
  }
}

/** 构造单条成员展示模型。 */
function buildMemberRow(
  member: RawOrganizationMember,
  departmentNames: ReadonlyMap<number, string>,
): MemberRowModel {
  const departmentName = member.departmentId === undefined || member.departmentId === 0
    ? '未分配部门'
    : departmentNames.get(member.departmentId) ?? `部门 #${member.departmentId}`
  return {
    id: member.id,
    displayName: member.nickname ?? member.username ?? `成员 #${member.id}`,
    username: member.username,
    departmentName,
    rolesLabel: member.roles.length > 0 ? member.roles.join('、') : '— — —',
    statusLabel: statusLabel(member.status),
  }
}

/** 构造成员分页展示模型。 */
function buildMembers(
  input: OrganizationViewModelInput,
  departmentNames: ReadonlyMap<number, string>,
): OrganizationMembersModel {
  const state = input.members.state
  const note = '成员列表按选中部门及其下级部门过滤后分页展示，关键词仍由后台检索。'
  if (input.members.state !== 'ready') {
    return {
      state,
      keyword: input.keyword,
      page: 1,
      pageSize: ORGANIZATION_PAGE_SIZE,
      total: 0,
      pageCount: 1,
      pages: [],
      rows: [],
      placeholder: fieldOf(undefined, SOURCES.members),
      note,
    }
  }
  const data = input.members.data
  const pageSize = data.pageSize > 0 ? data.pageSize : ORGANIZATION_PAGE_SIZE
  const pageCount = Math.max(1, Math.ceil(data.total / pageSize))
  const window = paginationWindow(data.page, pageCount)
  return {
    state,
    keyword: input.keyword,
    page: window.page,
    pageSize,
    total: data.total,
    pageCount,
    pages: window.pages,
    rows: data.list.map(member => buildMemberRow(member, departmentNames)),
    placeholder: fieldOf(undefined, SOURCES.members),
    note,
  }
}

/**
 * 构造组织架构完整视图模型。
 * @param input - 各区域加载结果、选中部门标识与已提交关键词。
 * @returns 部门树、选中部门信息与成员分页展示模型。
 */
export function buildOrganizationViewModel(input: OrganizationViewModelInput): OrganizationViewModel {
  const departments = buildDepartments(input)
  const selected = buildSelectedDepartment(input, departments)
  return {
    departments: {
      state: departments.state,
      rows: departments.rows,
      placeholder: fieldOf(undefined, SOURCES.departments),
    },
    selected: {
      department: selected.department,
      countsState: selected.countsState,
      placeholder: fieldOf(undefined, SOURCES.departments),
    },
    members: buildMembers(input, departments.names),
    readOnlyNote: '组织架构为只读视图，不提供成员编辑、启停、角色分配或删除操作；成员列表仅展示姓名、账号、部门、角色与状态，不展示手机号、邮箱等敏感字段。',
  }
}
