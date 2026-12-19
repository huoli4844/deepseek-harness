/**
 * 我的工作视图模型：岗位范围、简报摘要、风险任务列表与详情、近期里程碑与快捷入口。
 *
 * 纯函数，不依赖 React、网络或展示组件；所有展示值只来自宿主投影真实返回字段，
 * 缺失字段保持 undefined，由展示层渲染占位符并标注业务来源。
 */
import type { FieldModel, LoadedSectionState } from './model.ts'
import type {
  MyWorkPanelId,
  MyWorkSnapshot,
  RawMyWorkProfile,
  RawMyWorkRole,
} from './my-work-model.ts'
import { fieldOf, formatLoadedAt, sectionOf } from './viewmodel-utils.ts'

/** 风险任务筛选值。 */
export type MyWorkItemFilter = 'all' | 'risk' | 'task'

/** 业务来源展示名，避免在页面暴露请求地址。 */
const SOURCES = {
  profile: '岗位档案',
  briefing: '岗位简报',
  items: '工作台风险与任务投影',
  milestones: '工作台里程碑日历',
} as const

/** 快捷入口目录，顺序与岗位工作台侧栏一致。 */
export const MY_WORK_QUICK_ENTRIES: readonly QuickEntryModel[] = [
  { id: 'procurement', label: '采购工作台', description: '请购、订单与供应商协同', panelId: 'yuanshu-procurement-center' },
  { id: 'material', label: '物资工作台', description: '库存、到货与盘点协同', panelId: 'yuanshu-material-center' },
  { id: 'quality', label: '质量工作台', description: '检验、不合格与质量异常', panelId: 'yuanshu-quality-center' },
  { id: 'finance', label: '财务工作台', description: '单据待办、预算成本与台账', panelId: 'yuanshu-finance-center' },
  { id: 'human', label: '人力工作台', description: '员工生命周期与人力事项', panelId: 'yuanshu-human-center' },
  { id: 'project', label: '项目工作台', description: '项目组合、任务与里程碑', panelId: 'yuanshu-project-management' },
  { id: 'executive', label: '经营工作台', description: '岗位简报、决策队列与经营总览', panelId: 'yuanshu-executive-center' },
]

/** 单个岗位与范围展示项。 */
export interface MyWorkRoleModel {
  readonly id: string
  readonly name: string
  readonly scope: string
  readonly source: string
}

/** 页首岗位与范围提示模型。 */
export interface MyWorkHeaderModel {
  readonly state: LoadedSectionState
  readonly roles: readonly MyWorkRoleModel[]
  readonly rolesPlaceholder: FieldModel
  readonly workbench: FieldModel
  readonly tenant: FieldModel
  readonly capabilities: FieldModel
}

/** 每日简报单张摘要卡。 */
export interface BriefingCardModel {
  readonly id: string
  readonly title: string
  readonly field: FieldModel
}

/** 每日简报展示模型。 */
export interface MyWorkBriefingModel {
  readonly state: LoadedSectionState
  readonly cards: readonly BriefingCardModel[]
  readonly placeholder: FieldModel
}

/** 风险任务详情字段。 */
export interface WorkItemFieldModel {
  readonly id: string
  readonly label: string
  readonly field: FieldModel
}

/** 单条风险或任务展示模型。 */
export interface WorkItemModel {
  readonly id: string
  readonly kind: 'risk' | 'task'
  readonly kindLabel: string
  readonly title: string
  readonly meta: string
  readonly fields: readonly WorkItemFieldModel[]
}

/** 风险任务列表与详情展示模型。 */
export interface MyWorkItemsModel {
  readonly state: LoadedSectionState
  readonly filter: MyWorkItemFilter
  readonly total: number
  readonly riskCount: number
  readonly taskCount: number
  readonly filtered: number
  readonly list: readonly WorkItemModel[]
  readonly selected: WorkItemModel | undefined
  readonly filterEmptyNote: string
  readonly placeholder: FieldModel
  readonly note: string
}

/** 里程碑行展示模型。 */
export interface MilestoneRowModel {
  readonly id: string
  readonly title: string
  readonly detail: FieldModel
}

/** 近期里程碑展示模型。 */
export interface MyWorkMilestonesModel {
  readonly state: LoadedSectionState
  readonly rows: readonly MilestoneRowModel[]
  readonly placeholder: FieldModel
  readonly note: string
}

/** 快捷入口卡片模型。 */
export interface QuickEntryModel {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly panelId: MyWorkPanelId
}

/** 我的工作完整视图模型。 */
export interface MyWorkViewModel {
  readonly header: MyWorkHeaderModel
  readonly briefing: MyWorkBriefingModel
  readonly items: MyWorkItemsModel
  readonly milestones: MyWorkMilestonesModel
  readonly quickEntries: readonly QuickEntryModel[]
  readonly aggregationNote: string
  readonly loadedAt: string
}

/** 视图模型构造选项：容器保存筛选与选中状态后传入。 */
export interface BuildMyWorkViewModelOptions {
  readonly filter?: MyWorkItemFilter | undefined
  readonly selectedItemId?: string | undefined
}

/** 拼接单个岗位的数据范围文本；范围字段缺失时显示范围待确认。 */
function roleScope(role: RawMyWorkRole): string {
  const parts: string[] = []
  if (role.scopeType !== undefined) parts.push(`范围类型 ${role.scopeType}`)
  if (role.department !== undefined) parts.push(`部门 ${role.department}`)
  if (role.projectCount !== undefined) parts.push(`${role.projectCount} 个项目`)
  if (role.projectCodes.length > 0) {
    const shown = role.projectCodes.slice(0, 3).join('、')
    parts.push(role.projectCodes.length > 3 ? `项目 ${shown} 等 ${role.projectCodes.length} 项` : `项目 ${shown}`)
  }
  return parts.length === 0 ? '范围待确认' : parts.join(' · ')
}

/** 旧版后台仍可能返回“项目管理工作台”名称，展示时统一使用现行的“项目工作台”。 */
function displayWorkbenchName(name: string | undefined): string | undefined {
  return name === '项目管理工作台' ? '项目工作台' : name
}

/** 构造页首岗位与范围模型。 */
function buildHeader(snapshot: MyWorkSnapshot): MyWorkHeaderModel {
  const state = sectionOf(snapshot.profile)
  const data: RawMyWorkProfile | undefined = snapshot.profile.state === 'ready' ? snapshot.profile.data : undefined
  const capabilities = data?.capabilities
  let capabilityText: string | undefined
  if (capabilities !== undefined && capabilities.length > 0) {
    const shown = capabilities.slice(0, 6).join('、')
    capabilityText = capabilities.length > 6
      ? `${capabilities.length} 项：${shown} 等`
      : `${capabilities.length} 项：${shown}`
  }
  return {
    state,
    roles: data === undefined ? [] : data.roles.map((role, index) => ({
      id: role.code ?? `role-${index}`,
      name: role.name,
      scope: roleScope(role),
      source: SOURCES.profile,
    })),
    rolesPlaceholder: fieldOf(undefined, SOURCES.profile),
    workbench: fieldOf(displayWorkbenchName(data?.workbenchName), SOURCES.profile),
    tenant: fieldOf(data?.tenantName, SOURCES.profile),
    capabilities: fieldOf(capabilityText, SOURCES.profile),
  }
}

/** 构造每日简报摘要模型。 */
function buildBriefing(snapshot: MyWorkSnapshot): MyWorkBriefingModel {
  const state = sectionOf(snapshot.briefing)
  const cards: BriefingCardModel[] = snapshot.briefing.state === 'ready'
    ? snapshot.briefing.data.rows.map((row, index) => ({
      id: `briefing-${index}`,
      title: row.title,
      field: fieldOf(row.detail.trim() === '' ? undefined : row.detail, SOURCES.briefing),
    }))
    : []
  return { state, cards, placeholder: fieldOf(undefined, SOURCES.briefing) }
}

/** 构造单条风险或任务展示模型。 */
function buildWorkItem(item: {
  readonly kind: 'risk' | 'task'
  readonly id: number
  readonly title: string
  readonly code?: string | undefined
  readonly project?: string | undefined
  readonly owner?: string | undefined
  readonly deadline?: string | undefined
  readonly status?: string | undefined
}): WorkItemModel {
  const detailFields: readonly (readonly [string, string, string | undefined])[] = [
    ['code', '编号', item.code],
    ['project', '所属项目', item.project],
    ['owner', '负责人', item.owner],
    ['deadline', '截止/计划时间', item.deadline],
    ['status', '状态', item.status],
  ]
  const metaParts = [
    item.owner === undefined ? undefined : `负责人 ${item.owner}`,
    item.deadline === undefined ? undefined : `截止 ${item.deadline}`,
    item.status === undefined ? undefined : `状态 ${item.status}`,
  ].filter((part): part is string => part !== undefined)
  return {
    id: `${item.kind}-${item.id}`,
    kind: item.kind,
    kindLabel: item.kind === 'risk' ? '风险' : '任务',
    title: item.title,
    meta: metaParts.join(' · '),
    fields: detailFields.map(([id, label, value]) => ({
      id,
      label,
      field: fieldOf(value, SOURCES.items),
    })),
  }
}

/** 按类型筛选风险任务并选出详情项。 */
function buildItems(
  snapshot: MyWorkSnapshot,
  filter: MyWorkItemFilter,
  selectedItemId: string | undefined,
): MyWorkItemsModel {
  const state = sectionOf(snapshot.items)
  const rawItems = snapshot.items.state === 'ready' ? snapshot.items.data.items : []
  const all = rawItems.map(buildWorkItem)
  const riskCount = all.filter(item => item.kind === 'risk').length
  const taskCount = all.filter(item => item.kind === 'task').length
  const list = filter === 'all' ? all : all.filter(item => item.kind === filter)
  const selected = list.find(item => item.id === selectedItemId) ?? list[0]
  const filterEmptyNote = filter === 'all'
    ? '当前没有工作台投影返回的风险或任务。'
    : filter === 'risk' ? '当前没有工作台投影返回的风险项。' : '当前没有工作台投影返回的任务项。'
  return {
    state,
    filter,
    total: all.length,
    riskCount,
    taskCount,
    filtered: list.length,
    list,
    selected,
    filterEmptyNote,
    placeholder: fieldOf(undefined, SOURCES.items),
    note: '仅展示当前岗位工作台投影返回的风险与任务项；字段缺失保持占位，不推断严重度或状态含义。',
  }
}

/** 构造近期里程碑模型。 */
function buildMilestones(snapshot: MyWorkSnapshot): MyWorkMilestonesModel {
  const state = sectionOf(snapshot.milestones)
  const rows: MilestoneRowModel[] = snapshot.milestones.state === 'ready'
    ? snapshot.milestones.data.rows.map((row, index) => ({
      id: `milestone-${index}`,
      title: row.title,
      detail: fieldOf(row.detail.trim() === '' ? undefined : row.detail, SOURCES.milestones),
    }))
    : []
  return {
    state,
    rows,
    placeholder: fieldOf(undefined, SOURCES.milestones),
    note: '来源：工作台首页日历投影返回的里程碑行；未返回条目不补造，完整日程由日历页面展示。',
  }
}

/**
 * 构造我的工作完整视图模型。
 * @param snapshot - 数据层加载得到的原始快照。
 * @param options - 风险任务筛选与选中状态。
 * @returns 页面各区域展示模型、快捷入口与数据更新时间。
 */
export function buildMyWorkViewModel(
  snapshot: MyWorkSnapshot,
  options: BuildMyWorkViewModelOptions = {},
): MyWorkViewModel {
  const filter = options.filter ?? 'all'
  return {
    header: buildHeader(snapshot),
    briefing: buildBriefing(snapshot),
    items: buildItems(snapshot, filter, options.selectedItemId),
    milestones: buildMilestones(snapshot),
    quickEntries: MY_WORK_QUICK_ENTRIES,
    aggregationNote: '跨工作台个人队列聚合后续可由统一接口补齐；当前页面展示当前岗位投影真实返回的简报、风险、任务与里程碑，不推断其他工作台待办。',
    loadedAt: formatLoadedAt(snapshot.loadedAt),
  }
}
