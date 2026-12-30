/** 项目工作台导航与筛选规则：快捷入口、关注项下钻目标和项目列表筛选；纯函数，不依赖 React、网络或展示文案。 */
import type { ProjectDetailTab } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type {
  DeliveryView, DocsView, HomeView, PersonalRow, PersonalSection, RisksView, TasksView, WorkbenchTab,
} from './project-workbench-model.ts'

/** 项目列表的业务筛选条件，均对应项目卡真实字段。 */
export type ProjectListFilter = 'all' | 'high-risk' | 'medium-risk' | 'overdue' | 'active' | 'completed'

/** 个人事项分组键，既用于分类筛选也用于快捷入口计数。 */
export type PersonalCountKey = PersonalSection['key']

/** 项目工作台页签与子视图的跳转目标，只描述导航意图。 */
export interface ProjectNavigationTarget {
  readonly tab: WorkbenchTab
  readonly homeView?: HomeView | undefined
  readonly taskView?: TasksView | undefined
  readonly riskView?: RisksView | undefined
  readonly deliveryView?: DeliveryView | undefined
  readonly docsView?: DocsView | undefined
  readonly projectFilter?: ProjectListFilter | undefined
  readonly projectCode?: string | undefined
  readonly projectTab?: ProjectDetailTab | undefined
}

/** 项目经理日常快捷入口定义。 */
export interface ProjectQuickLink {
  readonly id: string
  readonly label: string
  readonly hint: string
  readonly target: ProjectNavigationTarget
  readonly countKey?: PersonalCountKey | undefined
}

/** 项目列表筛选选项。 */
export const PROJECT_LIST_FILTERS: readonly { readonly id: ProjectListFilter; readonly label: string }[] = [
  { id: 'all', label: '全部项目' },
  { id: 'high-risk', label: '高风险' },
  { id: 'medium-risk', label: '中风险' },
  { id: 'overdue', label: '有逾期里程碑' },
  { id: 'active', label: '进行中' },
  { id: 'completed', label: '已完成' },
]

/** 快捷办理入口，按项目经理每日查看与办理顺序排列。 */
export const PROJECT_QUICK_LINKS: readonly ProjectQuickLink[] = [
  { id: 'tasks', label: '我的任务', hint: '核对并更新我名下的任务',
    target: { tab: 'tasks', taskView: 'tasks' }, countKey: 'tasks' },
  { id: 'risks', label: '我的风险', hint: '跟进风险等级与应对措施',
    target: { tab: 'risks', riskView: 'risks' }, countKey: 'risks' },
  { id: 'gates', label: '我的门禁', hint: '核对评审门禁与评审结论',
    target: { tab: 'tasks', taskView: 'gates' }, countKey: 'gates' },
  { id: 'milestones', label: '我的里程碑', hint: '查看里程碑计划与实际完成',
    target: { tab: 'overview', projectFilter: 'all', projectTab: 'milestones' }, countKey: 'milestones' },
  { id: 'deliveries', label: '项目交付', hint: '跟踪交付物与客户接收节点',
    target: { tab: 'delivery', deliveryView: 'deliveries' } },
  { id: 'changes', label: '项目变更', hint: '处理变更原因与影响范围',
    target: { tab: 'risks', riskView: 'changes' } },
  { id: 'documents', label: '项目文档', hint: '按项目阶段查看文档模板',
    target: { tab: 'docs', docsView: 'documents' } },
]

const PERSONAL_SECTION_NOUNS: Readonly<Record<PersonalCountKey, string>> = {
  tasks: '任务', risks: '风险', gates: '门禁', milestones: '里程碑',
}

/**
 * 返回个人事项分组对应的业务页签与子视图。
 * @param key - 个人事项分组键。
 * @returns 跳转目标。
 */
export function personalSectionNavigation(key: PersonalCountKey): ProjectNavigationTarget {
  switch (key) {
    case 'tasks': return { tab: 'tasks', taskView: 'tasks' }
    case 'risks': return { tab: 'risks', riskView: 'risks' }
    case 'gates': return { tab: 'tasks', taskView: 'gates' }
    case 'milestones': return { tab: 'overview', projectFilter: 'all', projectTab: 'milestones' }
  }
}

/**
 * 返回个人事项办理按钮文案。
 * @param key - 个人事项分组键。
 * @returns 业务化的办理入口文案。
 */
export function personalSectionActionLabel(key: PersonalCountKey): string {
  return `前往项目${PERSONAL_SECTION_NOUNS[key]}办理`
}

/**
 * 返回单条个人事项的下钻目标；能按项目名称或编码匹配到项目卡时带入当前项目。
 * @param key - 个人事项分组键。
 * @param row - 个人事项行。
 * @param projects - 当前项目卡列表。
 * @returns 带项目上下文的跳转目标。
 */
export function personalRowNavigation(key: PersonalCountKey, row: PersonalRow,
  projects: readonly ProjectCardData[]): ProjectNavigationTarget {
  const base = personalSectionNavigation(key)
  const project = row.projectName === undefined ? undefined : findProject(projects, row.projectName)
  if (project === undefined) return base
  return key === 'milestones'
    ? { ...base, projectCode: project.code, projectTab: 'milestones' }
    : { ...base, projectCode: project.code }
}

/**
 * 返回关注事项的下钻目标；指标未开放时返回 undefined，避免渲染无效入口。
 * @param key - 关注事项标识。
 * @returns 项目总览筛选目标或 undefined。
 */
export function attentionNavigation(key: string): ProjectNavigationTarget | undefined {
  switch (key) {
    case 'highRisk':
    case 'riskHigh':
      return { tab: 'overview', projectFilter: 'high-risk' }
    case 'mediumRisk':
    case 'riskMedium':
      return { tab: 'overview', projectFilter: 'medium-risk' }
    case 'overdueMilestones':
    case 'overdueProjects':
      return { tab: 'overview', projectFilter: 'overdue' }
    case 'nextNode':
      return { tab: 'overview', projectFilter: 'all' }
    default:
      return undefined
  }
}

/**
 * 返回分析指标卡的下钻目标；非项目列表相关指标不提供跳转。
 * @param key - 指标标识。
 * @returns 项目总览筛选目标或 undefined。
 */
export function metricNavigation(key: string): ProjectNavigationTarget | undefined {
  switch (key) {
    case 'total':
      return { tab: 'overview', projectFilter: 'all' }
    case 'active':
      return { tab: 'overview', projectFilter: 'active' }
    case 'completed':
      return { tab: 'overview', projectFilter: 'completed' }
    case 'riskHigh':
      return { tab: 'overview', projectFilter: 'high-risk' }
    case 'riskMedium':
      return { tab: 'overview', projectFilter: 'medium-risk' }
    case 'overdueMilestones':
    case 'overdueProjects':
      return { tab: 'overview', projectFilter: 'overdue' }
    default:
      return undefined
  }
}

/**
 * 最近未完成节点的下钻目标：匹配到项目时同时选中项目并打开项目里程碑。
 * @param projectName - 聚合返回的最近节点所属项目名称或编码。
 * @param projects - 当前项目卡列表。
 * @returns 项目总览跳转目标。
 */
export function nextNodeNavigation(projectName: string | undefined, projects: readonly ProjectCardData[]): ProjectNavigationTarget {
  const project = projectName === undefined ? undefined : findProject(projects, projectName)
  return project === undefined
    ? { tab: 'overview', projectFilter: 'all' }
    : { tab: 'overview', projectFilter: 'all', projectCode: project.code, projectTab: 'milestones' }
}

/**
 * 按项目编码或名称精确匹配项目卡。
 * @param projects - 当前项目卡列表。
 * @param value - 项目编码或项目名称。
 * @returns 匹配到的项目卡或 undefined。
 */
export function findProject(projects: readonly ProjectCardData[], value: string): ProjectCardData | undefined {
  const target = value.trim()
  if (target === '') return undefined
  return projects.find(card => card.code.trim() === target || card.name.trim() === target)
}

/**
 * 判断项目卡是否符合筛选条件；缺失的逾期字段不视为零。
 * @param card - 项目卡。
 * @param filter - 业务筛选条件。
 * @returns 符合条件返回 true。
 */
export function projectMatchesFilter(card: ProjectCardData, filter: ProjectListFilter): boolean {
  switch (filter) {
    case 'high-risk': return card.riskLevel === 'high'
    case 'medium-risk': return card.riskLevel === 'medium'
    case 'overdue': return typeof card.overdueMilestones === 'number' && card.overdueMilestones > 0
    case 'active': return card.status === 'active'
    case 'completed': return card.status === 'completed'
    case 'all': return true
  }
}

/**
 * 按业务筛选与关键词过滤项目卡；关键词匹配项目名称、编码与项目经理。
 * @param cards - 项目卡列表。
 * @param filter - 业务筛选条件。
 * @param query - 关键词。
 * @returns 符合条件的项目卡。
 */
export function filterProjects(cards: readonly ProjectCardData[], filter: ProjectListFilter, query: string): readonly ProjectCardData[] {
  const needle = query.trim().toLocaleLowerCase('zh-CN')
  return cards.filter(card => projectMatchesFilter(card, filter) && (needle === ''
    || [card.code, card.name, card.managerName ?? ''].some(text => text.toLocaleLowerCase('zh-CN').includes(needle))))
}

/**
 * 按关注优先级排序项目卡：高风险且存在逾期里程碑优先，其次高风险、中风险，最后其余项目；同级保持原顺序。
 * @param cards - 项目卡列表。
 * @returns 排序后的项目卡列表，不修改原数组。
 */
export function prioritizeProjects(cards: readonly ProjectCardData[]): readonly ProjectCardData[] {
  const rank = (card: ProjectCardData): number => {
    const risk = card.riskLevel === 'high' ? 0 : card.riskLevel === 'medium' ? 1 : 2
    const overdue = typeof card.overdueMilestones === 'number' && card.overdueMilestones > 0 ? 0 : 1
    return risk * 2 + overdue
  }
  return cards
    .map((card, index) => ({ card, index, rank: rank(card) }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map(entry => entry.card)
}

/**
 * 统计各业务筛选条件下的项目数量，供筛选按钮展示。
 * @param cards - 项目卡列表。
 * @returns 每个筛选条件的项目数量。
 */
export function projectFilterCounts(cards: readonly ProjectCardData[]): Readonly<Record<ProjectListFilter, number>> {
  const counts: Record<ProjectListFilter, number> = {
    all: cards.length, 'high-risk': 0, 'medium-risk': 0, overdue: 0, active: 0, completed: 0,
  }
  for (const card of cards) {
    if (projectMatchesFilter(card, 'high-risk')) counts['high-risk'] += 1
    if (projectMatchesFilter(card, 'medium-risk')) counts['medium-risk'] += 1
    if (projectMatchesFilter(card, 'overdue')) counts.overdue += 1
    if (projectMatchesFilter(card, 'active')) counts.active += 1
    if (projectMatchesFilter(card, 'completed')) counts.completed += 1
  }
  return counts
}
