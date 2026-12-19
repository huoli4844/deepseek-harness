/**
 * 个人中心视图模型：基础资料、当前与兼任岗位、租户信息与权限概览。
 *
 * 纯函数，不依赖 React、网络或展示组件；各来源状态独立保留，
 * 字段缺失保持 undefined，由展示层渲染占位符并标注业务来源。
 */
import type { FieldModel, LoadedSectionState } from './model.ts'
import type {
  ProfileSnapshot,
  RawEmployeeAccess,
  RawPositionAssignment,
  RawPositionDefinition,
} from './profile-model.ts'
import { fieldOf, formatLoadedAt, sectionOf } from './viewmodel-utils.ts'

/** 业务来源展示名，避免在页面暴露请求地址。 */
const SOURCES = {
  me: '身份基础资料',
  profile: '工作台档案',
  positions: '岗位目录',
  assignments: '身份任职记录',
  access: '员工权限接口',
} as const

/** 单一来源读取受限或失败时的说明模型。 */
export interface ProfileNoticeModel {
  readonly state: 'denied' | 'failure'
  readonly what: string
}

/** 基础资料展示字段。 */
export interface ProfileFieldModel {
  readonly id: string
  readonly label: string
  readonly field: FieldModel
}

/** 基础资料区块模型。 */
export interface BasicSectionModel {
  readonly state: LoadedSectionState
  readonly fields: readonly ProfileFieldModel[]
  readonly notices: readonly ProfileNoticeModel[]
}

/** 单个岗位任职展示模型。 */
export interface PositionItemModel {
  readonly id: string
  readonly primary: boolean
  readonly name: FieldModel
  readonly rows: readonly ProfileFieldModel[]
}

/** 当前岗位与兼任岗位区块模型。 */
export interface PositionsSectionModel {
  readonly state: LoadedSectionState
  readonly definitionsState: LoadedSectionState
  readonly primary: readonly PositionItemModel[]
  readonly concurrent: readonly PositionItemModel[]
  readonly placeholder: FieldModel
  readonly note: string
}

/** 租户信息区块模型。 */
export interface TenantSectionModel {
  readonly state: LoadedSectionState
  readonly tenantName: FieldModel
  readonly tenantId: FieldModel
  readonly notices: readonly ProfileNoticeModel[]
  readonly note: string
}

/** 权限概览区块模型。 */
export interface AccessSectionModel {
  readonly state: LoadedSectionState
  readonly roles: FieldModel
  readonly permissions: readonly string[] | undefined
  readonly permissionCount: FieldModel
  readonly permissionNote: string
  readonly note: string
}

/** 个人中心完整视图模型。 */
export interface ProfileViewModel {
  readonly basic: BasicSectionModel
  readonly positions: PositionsSectionModel
  readonly tenant: TenantSectionModel
  readonly access: AccessSectionModel
  readonly loadedAt: string
}

/** 视图模型构造选项：测试可注入固定时间校验任职生效区间。 */
export interface BuildProfileViewModelOptions {
  readonly now?: number | undefined
}

/** 北京时间业务日期格式化器，仅用于比较任职生效日期。 */
const beijingDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' })

/** 账号创建时间仅带时区时转北京时间；无时区值保留原文。 */
function formatAccountTime(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  if (!/(?:Z|[+-]\d{2}:\d{2})$/iu.test(value)) return value
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return undefined
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'medium',
  }).format(new Date(timestamp))
}

/** 把单个来源的非就绪状态加入说明列表。 */
function collectNotice(
  notices: ProfileNoticeModel[],
  state: LoadedSectionState,
  what: string,
): void {
  if (state === 'denied' || state === 'failure') notices.push({ state, what })
}

/** 合并两个来源的状态：任一就绪即就绪，否则按失败优先、受限次之。 */
function combineStates(left: LoadedSectionState, right: LoadedSectionState): LoadedSectionState {
  if (left === 'ready' || right === 'ready') return 'ready'
  return left === 'failure' || right === 'failure' ? 'failure' : 'denied'
}

/** 构造基础资料区块。 */
function buildBasic(snapshot: ProfileSnapshot): BasicSectionModel {
  const me = snapshot.me.state === 'ready' ? snapshot.me.data : undefined
  const profile = snapshot.profile.state === 'ready' ? snapshot.profile.data : undefined
  const meState = sectionOf(snapshot.me)
  const profileState = sectionOf(snapshot.profile)
  const notices: ProfileNoticeModel[] = []
  collectNotice(notices, meState, SOURCES.me)
  collectNotice(notices, profileState, SOURCES.profile)

  const meRoles = me?.roles.map(role => role.name).filter(name => name !== '').join('、') ?? ''
  const profileRoles = profile?.roleNames.join('、') ?? ''
  const roleField = meRoles !== ''
    ? fieldOf(meRoles, SOURCES.me)
    : profileRoles !== ''
      ? fieldOf(profileRoles, SOURCES.profile)
      : fieldOf(undefined, SOURCES.me)
  const email = me?.email !== undefined
    ? fieldOf(me.email, SOURCES.me)
    : profile?.email !== undefined ? fieldOf(profile.email, SOURCES.profile) : fieldOf(undefined, SOURCES.me)
  const phone = me?.phone !== undefined
    ? fieldOf(me.phone, SOURCES.me)
    : profile?.phone !== undefined ? fieldOf(profile.phone, SOURCES.profile) : fieldOf(undefined, SOURCES.me)

  const fields: ProfileFieldModel[] = [
    { id: 'name', label: '姓名', field: fieldOf(me?.nickname, SOURCES.me) },
    { id: 'username', label: '账号', field: fieldOf(me?.username, SOURCES.me) },
    { id: 'id', label: '员工 ID', field: fieldOf(me === undefined ? undefined : String(me.id), SOURCES.me) },
    { id: 'role', label: '角色', field: roleField },
    { id: 'employeeNo', label: '工号', field: fieldOf(profile?.employeeNo, SOURCES.profile) },
    { id: 'department', label: '部门', field: fieldOf(profile?.department, SOURCES.profile) },
    { id: 'position', label: '档案岗位', field: fieldOf(profile?.position, SOURCES.profile) },
    { id: 'supervisor', label: '直属上级', field: fieldOf(profile?.supervisor, SOURCES.profile) },
    { id: 'email', label: '邮箱', field: email },
    { id: 'phone', label: '手机', field: phone },
    { id: 'accountCreated', label: '账号创建时间', field: fieldOf(formatAccountTime(me?.createdAt), SOURCES.me) },
    { id: 'workbench', label: '默认工作台', field: fieldOf(profile?.workbenchName, SOURCES.profile) },
  ]
  return { state: combineStates(meState, profileState), fields, notices }
}

/** 判断任职是否在指定北京时间业务日期生效。 */
function isActiveAssignment(row: RawPositionAssignment, today: string): boolean {
  if (row.status !== undefined && row.status !== 1) return false
  const from = row.startDate?.slice(0, 10) ?? ''
  const to = row.endDate?.slice(0, 10) ?? ''
  return (from === '' || from <= today) && (to === '' || to >= today)
}

/** 拼接任职生效区间；起止都缺失时返回 undefined。 */
function periodText(startDate: string | undefined, endDate: string | undefined): string | undefined {
  if (startDate === undefined && endDate === undefined) return undefined
  if (startDate !== undefined && endDate !== undefined) return `${startDate} 至 ${endDate}`
  return startDate !== undefined ? `起始 ${startDate}` : `截止 ${endDate}`
}

/** 解析岗位任职对应的目录项。 */
function definitionOf(
  row: RawPositionAssignment,
  definitions: ReadonlyMap<number, RawPositionDefinition>,
): RawPositionDefinition | undefined {
  return row.positionId === undefined ? undefined : definitions.get(row.positionId)
}

/** 构造单个岗位任职展示模型。 */
function buildPositionItem(
  row: RawPositionAssignment,
  definitions: ReadonlyMap<number, RawPositionDefinition>,
): PositionItemModel {
  const definition = definitionOf(row, definitions)
  const name = row.positionName ?? definition?.name
  const nameField = fieldOf(
    name,
    row.positionName !== undefined ? SOURCES.assignments : definition?.name !== undefined ? SOURCES.positions : SOURCES.assignments,
  )
  const description = row.positionDescription ?? definition?.description
  const rows: ProfileFieldModel[] = [
    { id: 'description', label: '职责描述', field: fieldOf(description, row.positionDescription !== undefined ? SOURCES.assignments : SOURCES.positions) },
    { id: 'level', label: '岗位层级', field: fieldOf(row.level, SOURCES.assignments) },
    { id: 'category', label: '岗位类别', field: fieldOf(row.category, SOURCES.assignments) },
    { id: 'projectRole', label: '项目角色', field: fieldOf(row.roleInProject, SOURCES.assignments) },
    { id: 'period', label: '生效期间', field: fieldOf(periodText(row.startDate, row.endDate), SOURCES.assignments) },
  ]
  return { id: `assignment-${row.id}`, primary: row.isPrimary, name: nameField, rows }
}

/** 构造当前岗位与兼任岗位区块。 */
function buildPositions(snapshot: ProfileSnapshot, now: number): PositionsSectionModel {
  const state = sectionOf(snapshot.assignments)
  const definitionsState = sectionOf(snapshot.positions)
  const definitions = new Map<number, RawPositionDefinition>()
  if (snapshot.positions.state === 'ready') {
    for (const item of snapshot.positions.data) definitions.set(item.id, item)
  }
  const primary: PositionItemModel[] = []
  const concurrent: PositionItemModel[] = []
  if (snapshot.assignments.state === 'ready') {
    const today = beijingDay.format(new Date(now))
    for (const row of snapshot.assignments.data) {
      if (!isActiveAssignment(row, today)) continue
      const item = buildPositionItem(row, definitions)
      if (item.primary) primary.push(item)
      else concurrent.push(item)
    }
  }
  return {
    state,
    definitionsState,
    primary,
    concurrent,
    placeholder: fieldOf(undefined, SOURCES.assignments),
    note: '当前任职按北京时间业务日期与任职生效区间筛选，多条有效任职优先主岗，兼任岗位单列；未返回的岗位字段保持占位。',
  }
}

/** 构造租户信息区块。 */
function buildTenant(snapshot: ProfileSnapshot): TenantSectionModel {
  const profileState = sectionOf(snapshot.profile)
  const accessState = sectionOf(snapshot.access)
  const profile = snapshot.profile.state === 'ready' ? snapshot.profile.data : undefined
  const access: RawEmployeeAccess | undefined = snapshot.access.state === 'ready' ? snapshot.access.data : undefined
  const notices: ProfileNoticeModel[] = []
  collectNotice(notices, profileState, SOURCES.profile)
  collectNotice(notices, accessState, SOURCES.access)
  return {
    state: combineStates(profileState, accessState),
    tenantName: fieldOf(profile?.tenant, SOURCES.profile),
    tenantId: fieldOf(access?.tenantId, SOURCES.access),
    notices,
    note: '租户切换与退出登录由 Harness 原生账号菜单负责，本页不提供切换或退出操作。',
  }
}

/** 构造权限概览区块。 */
function buildAccess(snapshot: ProfileSnapshot): AccessSectionModel {
  const state = sectionOf(snapshot.access)
  const access = snapshot.access.state === 'ready' ? snapshot.access.data : undefined
  const roles = access === undefined || access.roles === null
    ? undefined
    : access.roles.length === 0 ? '未分配角色' : access.roles.map(role => role.name).join('、')
  const permissions = access === undefined || access.permissions === null
    ? undefined
    : [...new Set(access.permissions)].sort((left, right) => left.localeCompare(right))
  const permissionCount = permissions === undefined ? undefined : `${permissions.length} 项`
  let permissionNote: string
  if (state !== 'ready') {
    permissionNote = ''
  } else if (permissions === undefined) {
    permissionNote = '权限接口未返回权限清单，可能后台未同步或账号无权限数据；业务接口仍会按后端校验。'
  } else if (permissions.length === 0) {
    permissionNote = '权限接口返回空权限列表，当前账号未被授予明确权限编码；业务接口仍会按后端校验。'
  } else {
    permissionNote = `共 ${permissions.length} 项权限编码（只读概览）；业务读写仍由后端按权限二次校验。`
  }
  return {
    state,
    roles: fieldOf(roles, SOURCES.access),
    permissions,
    permissionCount: fieldOf(permissionCount, SOURCES.access),
    permissionNote,
    note: '权限概览为只读列表，不提供授权、回收或角色分配操作；实际权限以业务接口二次校验为准。',
  }
}

/**
 * 构造个人中心完整视图模型。
 * @param snapshot - 数据层加载得到的原始快照。
 * @param options - 可选的固定时间，用于校验任职生效区间。
 * @returns 基础资料、岗位、租户、权限概览与数据更新时间。
 */
export function buildProfileViewModel(
  snapshot: ProfileSnapshot,
  options: BuildProfileViewModelOptions = {},
): ProfileViewModel {
  const now = options.now ?? Date.now()
  return {
    basic: buildBasic(snapshot),
    positions: buildPositions(snapshot, now),
    tenant: buildTenant(snapshot),
    access: buildAccess(snapshot),
    loadedAt: formatLoadedAt(snapshot.loadedAt),
  }
}
