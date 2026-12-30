/**
 * 我的工作视图模型：岗位范围、每日简报、决策队列、工作台事项、里程碑与日报周报。
 *
 * 纯函数，不依赖 React、网络或展示组件；所有展示值只来自宿主投影真实返回字段，
 * 缺失字段保持 undefined，由展示层渲染占位符。
 */
import type { FieldModel, LoadedSectionState } from './model.ts'
import type {
  MyWorkPanelId,
  MyWorkSnapshot,
  RawBriefingRow,
  RawDecisionItem,
} from './my-work-model.ts'
import { fieldOf, formatLoadedAt, sectionOf } from './viewmodel-utils.ts'
import { displayWorkbenchName, domainLabel, roleScopeText, severityLabel, workItemStatusLabel, workbenchPanelId } from './my-work-labels.ts'
import { buildMyWorkReports } from './my-work-report-viewmodel.ts'
import type { MyWorkReportModel } from './my-work-report-viewmodel.ts'

/** 风险任务筛选值。 */
export type MyWorkItemFilter = 'all' | 'risk' | 'task'

/** 业务来源展示名，避免在页面暴露请求地址。 */
const SOURCES = {
  profile: '岗位档案',
  briefing: '岗位简报',
  items: '工作台风险与任务投影',
  milestones: '工作台里程碑',
  decisions: '岗位决策队列',
  projects: '项目运营接口',
  dailyReport: '工作日报接口',
  weeklyReport: '工作周报接口',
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

/** 快捷入口卡片模型。 */
export interface QuickEntryModel {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly panelId: MyWorkPanelId
}

/** 单个岗位与范围展示项。 */
export interface MyWorkRoleModel {
  readonly id: string
  readonly name: string
  readonly scope: string
}

/** 页首岗位与范围提示模型。 */
export interface MyWorkHeaderModel {
  readonly state: LoadedSectionState
  readonly roles: readonly MyWorkRoleModel[]
  readonly workbench: string | undefined
  readonly tenant: string | undefined
  readonly capabilityItems: readonly string[]
}

/** 每日简报指标。 */
export interface MyWorkBriefingMetricModel {
  readonly label: string
  readonly value: string
}

/** 通用事项行模型。 */
export interface MyWorkRowModel {
  readonly id: string
  readonly title: string
  readonly detail: string
  readonly date?: string | undefined
}

/** 每日简报展示模型。 */
export interface MyWorkBriefingModel {
  readonly state: LoadedSectionState
  readonly greeting: string | undefined
  readonly kpis: readonly MyWorkBriefingMetricModel[]
  readonly today: readonly MyWorkRowModel[]
  readonly exceptions: readonly MyWorkRowModel[]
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
  readonly deadline?: string | undefined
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
}

/** 近期里程碑展示模型。 */
export interface MyWorkMilestonesModel {
  readonly state: LoadedSectionState
  readonly rows: readonly MyWorkRowModel[]
}

/** 决策队列单条事项展示模型。 */
export interface MyWorkDecisionModel {
  readonly id: string
  readonly title: string
  readonly domain: string | undefined
  readonly severity: string | undefined
  readonly deadline: string | undefined
  readonly recommendation: string | undefined
  readonly evidence: string | undefined
  readonly recordCode: string | undefined
  readonly projectName: string | undefined
}

/** 决策队列展示模型。 */
export interface MyWorkDecisionsModel {
  readonly state: LoadedSectionState
  readonly total: number
  readonly items: readonly MyWorkDecisionModel[]
}

/** 工作台首页统计摘要。 */
export interface MyWorkHomeModel {
  readonly state: LoadedSectionState
  readonly tasks: number | undefined
  readonly overdueTasks: number | undefined
  readonly risks: number | undefined
  readonly highRisks: number | undefined
}

/** 项目运营计数模型。 */
export interface MyWorkProjectTotalModel {
  readonly state: LoadedSectionState
  readonly total: number | undefined
}

/** 我的工作完整视图模型。 */
export interface MyWorkViewModel {
  readonly header: MyWorkHeaderModel
  readonly briefing: MyWorkBriefingModel
  readonly items: MyWorkItemsModel
  readonly milestones: MyWorkMilestonesModel
  readonly decisions: MyWorkDecisionsModel
  readonly home: MyWorkHomeModel
  readonly projectTotal: MyWorkProjectTotalModel
  readonly dailyReport: MyWorkReportModel
  readonly weeklyReport: MyWorkReportModel
  readonly quickEntries: readonly QuickEntryModel[]
  readonly loadedAt: string
}

/** 视图模型构造选项：容器保存筛选与选中状态后传入。 */
export interface BuildMyWorkViewModelOptions {
  readonly filter?: MyWorkItemFilter | undefined
  readonly selectedItemId?: string | undefined
  /** 当前员工已启用的工作台主面板标识；未提供时按全部可用处理。 */
  readonly availablePanels?: readonly string[] | undefined
}

/** 构造页首岗位与范围模型；工作台标题仅在对应工作台已启用时展示。 */
function buildHeader(snapshot: MyWorkSnapshot, availablePanels: readonly string[] | undefined): MyWorkHeaderModel {
  const state = sectionOf(snapshot.profile)
  const data = snapshot.profile.state === 'ready' ? snapshot.profile.data : undefined
  const panelId = workbenchPanelId(data)
  const workbenchVisible = availablePanels === undefined
    || (panelId !== undefined && availablePanels.includes(panelId))
  return {
    state,
    roles: data === undefined ? [] : data.roles.map((role, index) => ({
      id: role.code ?? `role-${index}`,
      name: role.name,
      scope: roleScopeText(role),
    })),
    workbench: workbenchVisible ? displayWorkbenchName(data?.workbenchName) : undefined,
    tenant: data?.tenantName,
    capabilityItems: data?.capabilities ?? [],
  }
}

/** 构造简报行模型。 */
function briefingRows(rows: readonly RawBriefingRow[], prefix: string): readonly MyWorkRowModel[] {
  return rows.map((row, index) => ({ id: `${prefix}-${index}`, title: row.title, detail: row.detail }))
}

/** 构造每日简报模型。 */
function buildBriefing(snapshot: MyWorkSnapshot): MyWorkBriefingModel {
  const state = sectionOf(snapshot.briefing)
  if (snapshot.briefing.state !== 'ready') {
    return { state, greeting: undefined, kpis: [], today: [], exceptions: [] }
  }
  const data = snapshot.briefing.data
  return {
    state,
    greeting: data.greeting,
    kpis: data.kpis,
    today: briefingRows(data.today, 'briefing-today'),
    exceptions: briefingRows(data.exceptions, 'briefing-exception'),
  }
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
  const statusLabel = workItemStatusLabel(item.status)

  const detailFields: readonly (readonly [string, string, string | undefined])[] = [
    ['code', '编号', item.code],
    ['project', '所属项目', item.project],
    ['owner', '负责人', item.owner],
    ['deadline', '截止/计划时间', item.deadline],
    ['status', '状态', statusLabel],
  ]
  const metaParts = [
    item.owner === undefined ? undefined : `负责人 ${item.owner}`,
    item.deadline === undefined ? undefined : `截止 ${item.deadline}`,
    statusLabel === undefined ? undefined : `状态 ${statusLabel}`,
  ].filter((part): part is string => part !== undefined)
  const deadline = item.deadline !== undefined && /^\d{4}-\d{2}-\d{2}/u.test(item.deadline)
    ? item.deadline.slice(0, 10) : undefined
  return {
    id: `${item.kind}-${item.id}`,
    kind: item.kind,
    kindLabel: item.kind === 'risk' ? '风险' : '任务',
    title: item.title,
    ...(deadline === undefined ? {} : { deadline }),
    meta: metaParts.join(' · '),
    fields: detailFields.map(([id, label, value]) => ({
      id, label, field: fieldOf(value, SOURCES.items),
    })),
  }
}

/** 按类型筛选风险任务并选出详情项。 */
function buildItems(snapshot: MyWorkSnapshot, filter: MyWorkItemFilter,
  selectedItemId: string | undefined): MyWorkItemsModel {
  const state = sectionOf(snapshot.home)
  const rawItems = snapshot.home.state === 'ready' ? snapshot.home.data.items : []
  const all = rawItems.map(buildWorkItem)
  const riskCount = all.filter(item => item.kind === 'risk').length
  const taskCount = all.filter(item => item.kind === 'task').length
  const list = filter === 'all' ? all : all.filter(item => item.kind === filter)
  const selected = list.find(item => item.id === selectedItemId) ?? list[0]
  const filterEmptyNote = filter === 'all'
    ? '当前没有工作台投影返回的风险或任务。'
    : filter === 'risk' ? '当前没有工作台投影返回的风险项。' : '当前没有工作台投影返回的任务项。'
  return { state, filter, total: all.length, riskCount, taskCount, filtered: list.length, list, selected, filterEmptyNote }
}

/** 构造近期里程碑模型。 */
function buildMilestones(snapshot: MyWorkSnapshot): MyWorkMilestonesModel {
  const state = sectionOf(snapshot.home)
  const rows = snapshot.home.state === 'ready'
    ? snapshot.home.data.milestones.map((row, index) => ({
      id: `milestone-${index}`, title: row.title, detail: row.detail,
      ...(row.date === undefined ? {} : { date: row.date }),
    }))
    : []
  return { state, rows }
}

/** 构造决策队列模型。 */
function buildDecisions(snapshot: MyWorkSnapshot): MyWorkDecisionsModel {
  const state = sectionOf(snapshot.decisions)
  if (snapshot.decisions.state !== 'ready') return { state, total: 0, items: [] }
  const items = snapshot.decisions.data.items.map((item: RawDecisionItem) => ({
    id: item.id,
    title: item.title,
    domain: domainLabel(item.domain),
    severity: severityLabel(item.severity),
    deadline: item.deadline,
    recommendation: item.recommendation,
    evidence: item.evidence,
    recordCode: item.recordCode,
    projectName: item.projectName,
  }))
  return { state, total: items.length, items }
}

/** 构造工作台首页统计摘要。 */
function buildHome(snapshot: MyWorkSnapshot): MyWorkHomeModel {
  const state = sectionOf(snapshot.home)
  if (snapshot.home.state !== 'ready') {
    return { state, tasks: undefined, overdueTasks: undefined, risks: undefined, highRisks: undefined }
  }
  const { items, metrics } = snapshot.home.data
  const taskCount = items.filter(item => item.kind === 'task').length
  const riskCount = items.filter(item => item.kind === 'risk').length
  return {
    state,
    tasks: metrics.my_open_tasks ?? taskCount,
    overdueTasks: metrics.my_overdue_tasks,
    risks: metrics.open_risks ?? riskCount,
    highRisks: metrics.high_risks,
  }
}

/** 构造项目运营数量模型。 */
function buildProjectTotal(snapshot: MyWorkSnapshot): MyWorkProjectTotalModel {
  return {
    state: sectionOf(snapshot.projectTotal),
    total: snapshot.projectTotal.state === 'ready' ? snapshot.projectTotal.data : undefined,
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
  const reports = buildMyWorkReports(snapshot)
  return {
    header: buildHeader(snapshot, options.availablePanels),
    briefing: buildBriefing(snapshot),
    items: buildItems(snapshot, filter, options.selectedItemId),
    milestones: buildMilestones(snapshot),
    decisions: buildDecisions(snapshot),
    home: buildHome(snapshot),
    projectTotal: buildProjectTotal(snapshot),
    dailyReport: reports.dailyReport,
    weeklyReport: reports.weeklyReport,
    quickEntries: MY_WORK_QUICK_ENTRIES,
    loadedAt: formatLoadedAt(snapshot.loadedAt),
  }
}
