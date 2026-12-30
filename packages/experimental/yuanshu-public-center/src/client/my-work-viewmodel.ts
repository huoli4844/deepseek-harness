/**
 * 我的工作视图模型：岗位范围、简报摘要、风险任务列表与详情、近期里程碑与快捷入口。
 *
 * 纯函数，不依赖 React、网络或展示组件；所有展示值只来自宿主投影真实返回字段，
 * 缺失字段保持 undefined，由展示层渲染占位符并标注业务来源。
 */
import type { FieldModel, LoadedSectionState, LoadResult } from './model.ts'
import type {
  MyWorkPanelId,
  MyWorkSnapshot,
  RawHomeRows,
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
  decisions: '岗位决策队列',
  workflows: '岗位工作投影',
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
  readonly capabilityItems: readonly string[]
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

/** 通用工作台投影行列表模型，用于待我决策、岗位工作方法与近期里程碑。 */
export interface MyWorkRowsModel {
  readonly state: LoadedSectionState
  readonly rows: readonly MilestoneRowModel[]
  readonly placeholder: FieldModel
  readonly note: string
}

/** 项目运营计数模型。 */
export interface MyWorkProjectTotalModel {
  readonly state: LoadedSectionState
  readonly total: number | undefined
  readonly field: FieldModel
  readonly note: string
}

/** 日报或周报正文块。 */
export interface ReportSectionModel {
  readonly label: string
  readonly text: string
}

/** 日报或周报展示模型。 */
export interface MyWorkReportModel {
  readonly state: LoadedSectionState
  readonly title: string
  readonly period: string
  readonly status: string | undefined
  readonly statusTone: 'submitted' | 'draft' | 'missing' | 'unknown'
  readonly submittedAt: string | undefined
  readonly sections: readonly ReportSectionModel[]
  readonly emptyText: string | undefined
  readonly note: string
}

/** 我的工作完整视图模型。 */
export interface MyWorkViewModel {
  readonly header: MyWorkHeaderModel
  readonly briefing: MyWorkBriefingModel
  readonly items: MyWorkItemsModel
  readonly milestones: MyWorkMilestonesModel
  readonly decisions: MyWorkRowsModel
  readonly workflows: MyWorkRowsModel
  readonly projectTotal: MyWorkProjectTotalModel
  readonly dailyReport: MyWorkReportModel
  readonly weeklyReport: MyWorkReportModel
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
  const capabilities = data?.capabilities ?? []
  const capabilityItems = capabilities
  const capabilityText = capabilityItems.length === 0 ? undefined : `${capabilityItems.length} 项`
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
    capabilityItems,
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

/** 构造通用工作台投影行列表。 */
function buildRowsSection(
  result: LoadResult<RawHomeRows>,
  source: string,
  idPrefix: string,
  note: string,
): MyWorkRowsModel {
  const rows: MilestoneRowModel[] = result.state === 'ready'
    ? result.data.rows.map((row, index) => ({
      id: `${idPrefix}-${index}`,
      title: row.title,
      detail: fieldOf(row.detail.trim() === '' ? undefined : row.detail, source),
    }))
    : []
  return {
    state: sectionOf(result),
    rows,
    placeholder: fieldOf(undefined, source),
    note,
  }
}

/** 构造项目运营数量模型。 */
function buildProjectTotal(snapshot: MyWorkSnapshot): MyWorkProjectTotalModel {
  const total = snapshot.projectTotal.state === 'ready' ? snapshot.projectTotal.data : undefined
  return {
    state: sectionOf(snapshot.projectTotal),
    total,
    field: fieldOf(total === undefined ? undefined : `${total} 个`, SOURCES.projects),
    note: '来源：项目运营接口返回的当前可访问项目总数；不推断未授权项目。',
  }
}

/** 格式化后台提交时间；无法解析时保留原文。 */
function formatReportTime(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return value
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(timestamp))
}

/** 按日期偏移计算周报周期结束日。 */
function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

/** 过滤空正文并生成报告内容块。 */
function reportSections(entries: readonly (readonly [string, string])[]): readonly ReportSectionModel[] {
  return entries
    .map(([label, text]) => ({ label, text: text.trim() }))
    .filter(section => section.text !== '')
}

/** 构造日报展示模型。 */
function buildDailyReport(snapshot: MyWorkSnapshot): MyWorkReportModel {
  const state = sectionOf(snapshot.dailyReport)
  const note = '来源：工作日报接口；仅展示当前员工本人已保存的日报。'
  if (snapshot.dailyReport.state !== 'ready') {
    return {
      state,
      title: '我的日报',
      period: '',
      status: undefined,
      statusTone: 'unknown',
      submittedAt: undefined,
      sections: [],
      emptyText: undefined,
      note,
    }
  }
  const { today, days, report } = snapshot.dailyReport.data
  if (report === null) {
    return {
      state: 'ready',
      title: '我的日报',
      period: `今日 ${today}`,
      status: '未填写',
      statusTone: 'missing',
      submittedAt: undefined,
      sections: [],
      emptyText: days.length === 0
        ? '近两月暂无已保存的日报记录。'
        : '未读取到最近一份日报详情，请稍后刷新重试。',
      note: days.length === 0 ? `${note}近两月未查询到已保存日报。` : `${note}近两月查询到 ${days.length} 天已保存日报。`,
    }
  }
  const sections = reportSections([
    ['今日完成', report.completedWork],
    ['进行中工作', report.inProgressWork],
    ['明日计划', report.plannedWork],
    ['问题与风险', report.issuesAndRisks],
    ['需要支持', report.needSupport],
  ])
  return {
    state: 'ready',
    title: '我的日报',
    period: `最近日报 ${report.workDate}`,
    status: report.status === 'submitted' ? '已提交' : '草稿',
    statusTone: report.status,
    submittedAt: formatReportTime(report.submittedAt),
    sections,
    emptyText: sections.length === 0 ? '日报已保存，但正文内容为空。' : undefined,
    note: days.length === 0 ? note : `${note}近两月共 ${days.length} 天已保存日报。`,
  }
}

/** 构造周报展示模型。 */
function buildWeeklyReport(snapshot: MyWorkSnapshot): MyWorkReportModel {
  const state = sectionOf(snapshot.weeklyReport)
  const note = '来源：工作周报接口；已检查本周与上一周，仅展示当前员工本人周报。'
  if (snapshot.weeklyReport.state !== 'ready') {
    return {
      state,
      title: '我的周报',
      period: '',
      status: undefined,
      statusTone: 'unknown',
      submittedAt: undefined,
      sections: [],
      emptyText: undefined,
      note,
    }
  }
  const { currentWeekStart, weeks } = snapshot.weeklyReport.data
  const current = weeks.find(week => week.weekStart === currentWeekStart)
  const found = current !== undefined && current.report !== null ? current : weeks.find(week => week.report !== null)
  if (found === undefined || found.report === null) {
    return {
      state: 'ready',
      title: '我的周报',
      period: `本周 ${currentWeekStart} 至 ${addDays(currentWeekStart, 6)}`,
      status: '未填写',
      statusTone: 'missing',
      submittedAt: undefined,
      sections: [],
      emptyText: '本周及上一周暂无已保存的周报记录。',
      note,
    }
  }
  const report = found.report
  const periodStart = report.periodStart === '' ? found.weekStart : report.periodStart
  const periodEnd = report.periodEnd === '' ? addDays(found.weekStart, 6) : report.periodEnd
  const sections = reportSections([
    ['进展摘要', report.progressSummary],
    ['已完成工作', report.completedWork],
    ['计划工作', report.plannedWork],
    ['问题与风险', report.issuesAndRisks],
    ['需要支持', report.needSupport],
  ])
  return {
    state: 'ready',
    title: '我的周报',
    period: found.weekStart === currentWeekStart
      ? `本周 ${periodStart} 至 ${periodEnd}`
      : `最近周报 ${periodStart} 至 ${periodEnd}`,
    status: report.status === 'submitted' ? '已提交' : '草稿',
    statusTone: report.status,
    submittedAt: formatReportTime(report.submittedAt),
    sections,
    emptyText: sections.length === 0 ? '周报已保存，但正文内容为空。' : undefined,
    note,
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
    decisions: buildRowsSection(
      snapshot.decisions,
      SOURCES.decisions,
      'decision',
      '来源：岗位决策队列投影；展示待我决策事项，严重度、推荐动作与业务对象以来源工作台为准。',
    ),
    workflows: buildRowsSection(
      snapshot.workflows,
      SOURCES.workflows,
      'workflow',
      '来源：岗位工作投影返回的岗位工作方法；未返回条目不补造。',
    ),
    projectTotal: buildProjectTotal(snapshot),
    dailyReport: buildDailyReport(snapshot),
    weeklyReport: buildWeeklyReport(snapshot),
    quickEntries: MY_WORK_QUICK_ENTRIES,
    aggregationNote: '跨工作台个人队列聚合后续可由统一接口补齐；当前页面展示当前岗位投影、项目运营接口、工作日报与工作周报真实返回的数据，不推断其他工作台待办。',
    loadedAt: formatLoadedAt(snapshot.loadedAt),
  }
}
