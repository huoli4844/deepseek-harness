/** 组织架构视图模型：部门与人员树、未匹配到部门根节点、选中人员属性与顶部统计；纯函数，不依赖 React、网络或展示组件。 */
import type { FieldModel, SectionLoad, SectionState } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { RawDepartment, RawOrganizationMember } from './organization-model.ts'
import { filterOrganizationTree } from './organization-tree-filter.ts'
import { fieldOf, formatAccountTimeText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 业务来源展示名，避免在页面暴露请求地址。 */
const SOURCES = {
  departments: '组织部门树',
  members: '组织成员列表',
} as const

/** 组织树选中目标：部门、人员或未匹配到部门的根节点。 */
export type OrganizationSelection =
  | { readonly kind: 'department'; readonly id: number }
  | { readonly kind: 'member'; readonly id: number }
  | { readonly kind: 'unassigned' }

/** 视图模型输入：容器保存各部门与成员目录加载结果、当前选中目标后传入。 */
export interface OrganizationViewModelInput {
  readonly departments: SectionLoad<readonly RawDepartment[]>
  readonly directory: SectionLoad<readonly RawOrganizationMember[]>
  readonly selection: OrganizationSelection | undefined
  /** 组织架构快速搜索关键词；为空时展示完整树。 */
  readonly keyword: string
}

/** 组织树节点：部门、未匹配到部门根节点或人员叶子。 */
export interface OrganizationTreeNodeModel {
  readonly key: string
  readonly kind: 'department' | 'unassigned' | 'member'
  readonly name: string
  readonly depth: number
  readonly hasChildren: boolean
  readonly meta: string | undefined
  /** 头像地址；仅成员节点可能带，缺省表示无头像。 */
  readonly avatar?: string | undefined
  readonly selection: OrganizationSelection
  readonly children: readonly OrganizationTreeNodeModel[]
  /** 搜索匹配文本，包含名称、账号、角色或负责人等可检索属性。 */
  readonly searchText: string
}

/** 选中部门信息模型。 */
export interface SelectedDepartmentModel {
  readonly id: number
  readonly name: string
  readonly parentName: string | undefined
  readonly leader: FieldModel
  readonly directMembers: FieldModel
  readonly totalMembers: FieldModel
}

/** 人员属性字段模型。 */
export interface PersonFieldModel {
  readonly id: string
  readonly label: string
  readonly field: FieldModel
}

/** 选中人员属性模型。 */
export interface SelectedPersonModel {
  readonly id: number
  readonly name: string
  readonly statusLabel: string
  readonly departmentName: string
  /** 头像地址；缺省表示无头像，显示首字。 */
  readonly avatar?: string | undefined
  readonly fields: readonly PersonFieldModel[]
}

/** 选中未匹配到部门分组模型。 */
export interface SelectedUnassignedModel {
  readonly name: string
  readonly memberCount: FieldModel
  readonly note: string
}

/** 右侧内容区选中模型。 */
export type OrganizationSelectionModel =
  | { readonly kind: 'none'; readonly placeholder: FieldModel }
  | { readonly kind: 'department'; readonly department: SelectedDepartmentModel; readonly countsState: SectionState }
  | { readonly kind: 'unassigned'; readonly group: SelectedUnassignedModel }
  | { readonly kind: 'person'; readonly person: SelectedPersonModel }

/** 组织架构完整视图模型。 */
export interface OrganizationViewModel {
  readonly tree: {
    readonly state: SectionState
    readonly directoryState: SectionState
    readonly selectedKey: string | undefined
    readonly keyword: string
    readonly nodes: readonly OrganizationTreeNodeModel[]
    readonly placeholder: FieldModel
  }
  readonly selected: OrganizationSelectionModel
  readonly stats: {
    readonly departments: string
    readonly members: string
    readonly directMembers: string
    readonly unassigned: string
  }
  readonly readOnlyNote: string
}

const PLACEHOLDER = '— — —'

/** 把成员状态数值转为展示文本。 */
function statusValue(status: number | undefined): string | undefined {
  if (status === 1) return '启用'
  if (status === 0) return '停用'
  return undefined
}

/** 成员展示名称：昵称优先，其次账号，最后使用标识兜底。 */
function memberName(member: RawOrganizationMember): string {
  return member.nickname ?? member.username ?? `成员 #${member.id}`
}

/** 部门展示名称：名称为空时使用标识兜底。 */
function departmentName(node: RawDepartment): string {
  return node.name.trim() === '' ? `部门 #${node.id}` : node.name
}

/** 把部门树展开为节点与名称映射，保留嵌套关系。 */
function flattenDepartments(nodes: readonly RawDepartment[]): {
  readonly all: readonly RawDepartment[]
  readonly names: ReadonlyMap<number, string>
  readonly ids: ReadonlySet<number>
} {
  const all: RawDepartment[] = []
  const names = new Map<number, string>()
  const walk = (items: readonly RawDepartment[]): void => {
    for (const node of items) {
      all.push(node)
      names.set(node.id, departmentName(node))
      walk(node.children)
    }
  }
  walk(nodes)
  return { all, names, ids: new Set(all.map(node => node.id)) }
}

/** 成员目录汇总：按部门分组成员、未匹配到部门成员与部门直属人数。 */
interface DirectorySummary {
  readonly membersById: ReadonlyMap<number, RawOrganizationMember>
  readonly byDepartment: ReadonlyMap<number, readonly RawOrganizationMember[]>
  readonly unassigned: readonly RawOrganizationMember[]
  readonly directCounts: ReadonlyMap<number, number>
}

/** 把部门 ID 为空、为 0 或无法在部门树中匹配的成员归入未匹配到部门。 */
function summarizeDirectory(
  directory: readonly RawOrganizationMember[] | undefined,
  departmentIds: ReadonlySet<number>,
): DirectorySummary | undefined {
  if (directory === undefined) return undefined
  const membersById = new Map<number, RawOrganizationMember>()
  const byDepartment = new Map<number, RawOrganizationMember[]>()
  const directCounts = new Map<number, number>()
  const unassigned: RawOrganizationMember[] = []
  for (const member of directory) {
    membersById.set(member.id, member)
    const departmentId = member.departmentId
    if (departmentId !== undefined && departmentId > 0 && departmentIds.has(departmentId)) {
      const list = byDepartment.get(departmentId)
      if (list === undefined) byDepartment.set(departmentId, [member])
      else list.push(member)
      directCounts.set(departmentId, (directCounts.get(departmentId) ?? 0) + 1)
    } else {
      unassigned.push(member)
    }
  }
  for (const list of byDepartment.values()) list.sort((left, right) => left.id - right.id)
  unassigned.sort((left, right) => left.id - right.id)
  return { membersById, byDepartment, unassigned, directCounts }
}

/** 自底向上汇总部门及其全部下级部门的成员数量。 */
function subtreeCounts(
  nodes: readonly RawDepartment[],
  directCounts: ReadonlyMap<number, number>,
): ReadonlyMap<number, number> {
  const totals = new Map<number, number>()
  const walk = (node: RawDepartment): number => {
    const total = (directCounts.get(node.id) ?? 0) + node.children.reduce((sum, child) => sum + walk(child), 0)
    totals.set(node.id, total)
    return total
  }
  for (const node of nodes) walk(node)
  return totals
}

/** 构造人员属性字段列表。 */
function personFields(
  member: RawOrganizationMember,
  departmentNameText: string,
): readonly PersonFieldModel[] {
  const source = SOURCES.members
  return [
    { id: 'memberId', label: '成员编号', field: fieldOf(String(member.id), source) },
    { id: 'username', label: '账号', field: fieldOf(member.username, source) },
    { id: 'tenantUsername', label: '租户账号', field: fieldOf(member.tenantUsername, source) },
    { id: 'department', label: '所属部门', field: fieldOf(departmentNameText, source) },
    { id: 'roles', label: '角色', field: fieldOf(member.roles.length > 0 ? member.roles.join('、') : undefined, source) },
    { id: 'status', label: '状态', field: fieldOf(statusValue(member.status), source) },
    { id: 'email', label: '邮箱', field: fieldOf(member.email, source) },
    { id: 'phone', label: '手机', field: fieldOf(member.phone, source) },
    { id: 'createdAt', label: '账号创建时间', field: fieldOf(formatAccountTimeText(member.createdAt), source) },
    { id: 'updatedAt', label: '账号更新时间', field: fieldOf(formatAccountTimeText(member.updatedAt), source) },
  ]
}

/** 构造单个人员树节点。 */
function buildMemberNode(
  member: RawOrganizationMember,
  depth: number,
): OrganizationTreeNodeModel {
  return {
    key: `member:${String(member.id)}`,
    kind: 'member',
    name: memberName(member),
    depth,
    hasChildren: false,
    meta: statusValue(member.status) ?? PLACEHOLDER,
    ...(member.avatar !== undefined ? { avatar: member.avatar } : {}),
    selection: { kind: 'member', id: member.id },
    children: [],
    searchText: [memberName(member), member.username ?? '', ...member.roles].join(' ').toLocaleLowerCase(),
  }
}

/** 构造部门树节点及递归子节点（先下级部门后直属人员）。 */
function buildDepartmentNode(
  node: RawDepartment,
  depth: number,
  summary: DirectorySummary | undefined,
  totals: ReadonlyMap<number, number> | undefined,
): OrganizationTreeNodeModel {
  const name = departmentName(node)
  const childDepartments = node.children.map(child =>
    buildDepartmentNode(child, depth + 1, summary, totals))
  const directMembers = (summary?.byDepartment.get(node.id) ?? []).map(member =>
    buildMemberNode(member, depth + 1))
  const children = [...childDepartments, ...directMembers]
  const total = totals?.get(node.id)
  return {
    key: `department:${String(node.id)}`,
    kind: 'department',
    name,
    depth,
    hasChildren: children.length > 0,
    meta: total === undefined ? undefined : `${String(total)} 人`,
    selection: { kind: 'department', id: node.id },
    children,
    searchText: [name, node.leader ?? ''].join(' ').toLocaleLowerCase(),
  }
}

/** 构造组织树根节点，包含有未匹配成员时挂载的根分组。 */
function buildTreeNodes(
  departments: readonly RawDepartment[] | undefined,
  summary: DirectorySummary | undefined,
  totals: ReadonlyMap<number, number> | undefined,
): readonly OrganizationTreeNodeModel[] {
  if (departments === undefined) return []
  const nodes = departments.map(node => buildDepartmentNode(node, 0, summary, totals))
  if (summary !== undefined && summary.unassigned.length > 0) {
    nodes.push({
      key: 'unassigned',
      kind: 'unassigned',
      name: '未匹配到部门',
      depth: 0,
      hasChildren: true,
      meta: `${String(summary.unassigned.length)} 人`,
      selection: { kind: 'unassigned' },
      children: summary.unassigned.map(member => buildMemberNode(member, 1)),
      searchText: '未匹配到部门'.toLocaleLowerCase(),
    })
  }
  return nodes
}

/** 解析选中部门信息；选中标识失效时返回 undefined。 */
function buildSelectedDepartment(
  selection: OrganizationSelection | undefined,
  departments: readonly RawDepartment[] | undefined,
  names: ReadonlyMap<number, string>,
  summary: DirectorySummary | undefined,
  totals: ReadonlyMap<number, number> | undefined,
): SelectedDepartmentModel | undefined {
  if (selection?.kind !== 'department' || departments === undefined) return undefined
  const node = flattenDepartments(departments).all.find(item => item.id === selection.id)
  if (node === undefined) return undefined
  const direct = summary === undefined ? undefined : summary.directCounts.get(node.id) ?? 0
  const total = totals?.get(node.id)
  return {
    id: node.id,
    name: departmentName(node),
    parentName: node.parentId > 0 ? names.get(node.parentId) : undefined,
    leader: fieldOf(node.leader, SOURCES.departments),
    directMembers: fieldOf(direct === undefined ? undefined : `${String(direct)} 人`, SOURCES.members),
    totalMembers: fieldOf(total === undefined ? undefined : `${String(total)} 人`, SOURCES.members),
  }
}

/** 解析选中人员属性；目录未就绪或人员不存在时返回 undefined。 */
function buildSelectedPerson(
  selection: OrganizationSelection | undefined,
  summary: DirectorySummary | undefined,
  names: ReadonlyMap<number, string>,
): SelectedPersonModel | undefined {
  if (selection?.kind !== 'member' || summary === undefined) return undefined
  const member = summary.membersById.get(selection.id)
  if (member === undefined) return undefined
  const departmentNameText = member.departmentId !== undefined && member.departmentId > 0
    ? names.get(member.departmentId) ?? '未匹配到部门'
    : '未匹配到部门'
  return {
    id: member.id,
    name: memberName(member),
    statusLabel: statusValue(member.status) ?? PLACEHOLDER,
    departmentName: departmentNameText,
    ...(member.avatar !== undefined ? { avatar: member.avatar } : {}),
    fields: personFields(member, departmentNameText),
  }
}

/** 构造右侧详情区模型。 */
function buildSelection(
  input: OrganizationViewModelInput,
  departments: readonly RawDepartment[] | undefined,
  names: ReadonlyMap<number, string>,
  summary: DirectorySummary | undefined,
  totals: ReadonlyMap<number, number> | undefined,
): OrganizationSelectionModel {
  const placeholder = fieldOf(undefined, SOURCES.members)
  if (input.selection?.kind === 'department') {
    const department = buildSelectedDepartment(input.selection, departments, names, summary, totals)
    if (department !== undefined) {
      return { kind: 'department', department, countsState: input.directory.state }
    }
  }
  if (input.selection?.kind === 'member') {
    const person = buildSelectedPerson(input.selection, summary, names)
    if (person !== undefined) return { kind: 'person', person }
  }
  if (input.selection?.kind === 'unassigned' && summary !== undefined && summary.unassigned.length > 0) {
    return {
      kind: 'unassigned',
      group: {
        name: '未匹配到部门',
        memberCount: fieldOf(`${String(summary.unassigned.length)} 人`, SOURCES.members),
        note: '这些成员在元枢后台未设置部门或所属部门不存在。',
      },
    }
  }
  return { kind: 'none', placeholder }
}

/** 把字段模型转为顶部统计文本，未就绪或缺失时返回占位符。 */
function fieldStatText(field: FieldModel): string {
  return field.tier === 'ready' && field.value !== undefined ? field.value : PLACEHOLDER
}

/**
 * 构造组织架构完整视图模型。
 * @param input - 部门树、成员目录加载结果与当前选中目标。
 * @returns 组织树、选中详情与顶部统计模型。
 */
export function buildOrganizationViewModel(input: OrganizationViewModelInput): OrganizationViewModel {
  const departments = input.departments.state === 'ready' ? input.departments.data : undefined
  const directory = input.directory.state === 'ready' ? input.directory.data : undefined
  const flattened = departments === undefined
    ? { all: [], names: new Map<number, string>(), ids: new Set<number>() }
    : flattenDepartments(departments)
  const summary = summarizeDirectory(directory, flattened.ids)
  const totals = summary === undefined ? undefined : subtreeCounts(departments ?? [], summary.directCounts)
  const nodes = filterOrganizationTree(buildTreeNodes(departments, summary, totals), input.keyword)
  const selected = buildSelection(input, departments, flattened.names, summary, totals)
  const directText = selected.kind === 'department'
    ? fieldStatText(selected.department.directMembers)
    : PLACEHOLDER
  return {
    tree: {
      state: input.departments.state,
      directoryState: input.directory.state,
      selectedKey: input.selection === undefined
        ? undefined
        : input.selection.kind === 'unassigned'
          ? 'unassigned'
          : `${input.selection.kind}:${String(input.selection.id)}`,
      keyword: input.keyword,
      nodes,
      placeholder: fieldOf(undefined, SOURCES.departments),
    },
    selected,
    stats: {
      departments: departments === undefined ? PLACEHOLDER : `${String(flattened.all.length)} 个`,
      members: directory === undefined ? PLACEHOLDER : `${String(directory.length)} 人`,
      directMembers: directText,
      unassigned: summary === undefined ? PLACEHOLDER : `${String(summary.unassigned.length)} 人`,
    },
    readOnlyNote: '组织架构为只读视图，不提供成员编辑、启停、角色分配或删除操作；人员属性来自组织成员查询接口，缺失字段显示占位。',
  }
}
