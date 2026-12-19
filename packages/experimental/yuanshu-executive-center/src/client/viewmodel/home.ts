/**
 * 工作台首页视图模型：我的工作台与经营驾驶舱。
 *
 * 纯函数，不依赖 React 或网络；所有字段只来自宿主已返回数据，缺失值保持占位。
 */
import type {
  ExecutiveSnapshot,
  LoadResult,
  RawExecutiveProfile,
  RawExecutiveRole,
  RawHomeRows,
  RawProjectMetrics,
} from '../model.ts'
import type {
  BriefingModel,
  CockpitModel,
  DecisionsModel,
  HomeMineModel,
  MetricGroupModel,
  MetricModel,
  ProfileModel,
} from '../view-model.ts'
import {
  SOURCES,
  buildSalesMonthsModel,
  fieldOf,
  formatAmount,
  formatCount,
  formatPair,
  formatPercent,
  metricOf,
  pendingField,
  sectionOf,
} from './metrics.ts'

/** 拼接单个岗位的数据范围文本；范围字段缺失时显示范围待确认。 */
function roleScope(role: RawExecutiveRole): string {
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

/** 旧版后台仍可能返回“总经理工作台”名称，展示时统一使用现行的“经营工作台”。 */
function displayWorkbenchName(name: string | undefined): string | undefined {
  return name === '总经理工作台' ? '经营工作台' : name
}

/** 构造岗位与范围展示模型。 */
function buildProfileModel(result: LoadResult<RawExecutiveProfile>): ProfileModel {
  const state = sectionOf(result)
  const data = result.state === 'ready' ? result.data : undefined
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
    workbench: fieldOf(displayWorkbenchName(data?.workbenchName), SOURCES.profile),
    tenant: fieldOf(data?.tenantName, SOURCES.profile),
    capabilities: fieldOf(capabilityText, SOURCES.profile),
    rolesPlaceholder: fieldOf(undefined, SOURCES.profile),
  }
}

/** 构造每日简报展示模型。 */
function buildBriefingModel(result: LoadResult<RawHomeRows>): BriefingModel {
  const state = sectionOf(result)
  const rows = result.state === 'ready'
    ? result.data.rows.map((row, index) => ({
      id: `briefing-${index}`,
      title: row.title,
      detail: row.detail.trim() === '' ? '— — —' : row.detail,
    }))
    : []
  return { state, rows, placeholder: fieldOf(undefined, SOURCES.briefing) }
}

/** 构造项目运营指标组。 */
function buildProjectGroup(result: ExecutiveSnapshot['projectOperations']): MetricGroupModel {
  const state = sectionOf(result)
  const source = SOURCES.projectOperations
  const metrics: RawProjectMetrics | undefined = result.state === 'ready' ? result.data.metrics : undefined
  const items: MetricModel[] = state !== 'ready' ? [] : [
    metricOf('project-total', '项目总数', formatCount(metrics?.total, '个'), source),
    metricOf('project-active', '进行中项目', formatCount(metrics?.active, '个'), source),
    metricOf('project-completed', '已完工项目', formatCount(metrics?.completed, '个'), source),
    metricOf('project-risk-high', '高风险项目', formatCount(metrics?.riskHigh, '个'), source),
    metricOf('project-risk-medium', '中风险项目', formatCount(metrics?.riskMedium, '个'), source),
    metricOf('project-overdue-milestones', '逾期节点', formatCount(metrics?.overdueMilestones, '个'), source),
    metricOf('project-overdue-projects', '逾期项目', formatCount(metrics?.overdueProjects, '个'), source),
    metricOf('project-avg-progress', '平均进度', formatPercent(metrics?.avgProgress), source),
    metricOf('project-milestones', '节点完成', formatPair(metrics?.milestoneDone, metrics?.milestoneTotal), source),
    metricOf('project-budget', '预算合计', formatAmount(metrics?.budgetTotal), source),
    metricOf('project-actual', '成本合计', formatAmount(metrics?.actualTotal), source),
    metricOf('project-contract', '合同合计', formatAmount(metrics?.contractTotal), source),
    metricOf('project-labor-hours', '工时合计', formatCount(metrics?.laborHours, '小时'), source),
    metricOf('project-labor-cost', '工时成本', formatAmount(metrics?.laborCost), source),
    metricOf('project-next-node', '最近节点', metrics?.nextNode === undefined
      ? undefined
      : `${metrics.nextNode.name} · ${metrics.nextNode.project} · ${metrics.nextNode.planDate}`, source),
  ]
  return {
    id: 'project',
    title: '项目运营',
    state,
    note: '口径：宿主按当前授权项目列表（最多 20 条）聚合预算、工时与里程碑；缺失字段保持占位。',
    metrics: items,
  }
}

/** 构造财务组合指标组。 */
function buildFinanceGroup(result: ExecutiveSnapshot['finance']): MetricGroupModel {
  const state = sectionOf(result)
  const source = SOURCES.finance
  const data = result.state === 'ready' ? result.data : undefined
  const items: MetricModel[] = state !== 'ready' ? [] : [
    metricOf('finance-projects', '授权项目数', formatCount(data?.projectCount, '个'), source),
    metricOf('finance-active', '在建项目', formatCount(data?.activeProjects, '个'), source),
    metricOf('finance-completed', '已完工项目', formatCount(data?.completedProjects, '个'), source),
    metricOf('finance-contract', '合同金额', formatAmount(data?.contractAmount), source),
    metricOf('finance-budget', '预算总额', formatAmount(data?.budgetTotal), source),
    metricOf('finance-cost', '累计成本', formatAmount(data?.actualCost), source),
    metricOf('finance-margin', '毛利', formatAmount(data?.grossMargin), source),
    metricOf('finance-margin-rate', '毛利率', formatPercent(data?.grossMarginRate), source),
    metricOf('finance-paid', '已付款合计', formatAmount(data?.paidTotal), source),
    metricOf('finance-committed', '已承诺合计', formatAmount(data?.committedTotal), source),
    metricOf('finance-forecast', '预测总额', formatAmount(data?.forecastTotal), source),
    metricOf('finance-invoiced', '已开票合计', formatAmount(data?.invoicedTotal), source),
    metricOf('finance-labor-hours', '累计工时', formatCount(data?.laborHours, '小时'), source),
  ]
  return {
    id: 'finance',
    title: '财务组合',
    state,
    note: '口径：按当前权限可访问项目的财务汇总；公司级营业收入、利润、现金流、应收账龄未接入，页面不填零。',
    metrics: items,
  }
}

/** 构造经营分析覆盖指标组。 */
function buildOverviewGroup(result: ExecutiveSnapshot['overview']): MetricGroupModel {
  const state = sectionOf(result)
  const source = SOURCES.overview
  const data = result.state === 'ready' ? result.data : undefined
  const items: MetricModel[] = state !== 'ready' ? [] : [
    metricOf('overview-suppliers', '供应商档案', formatCount(data?.supplierRecords, '家'), source),
    metricOf('overview-pending-suppliers', '待准入供应商', formatCount(data?.pendingSuppliers, '家'), source),
    metricOf('overview-materials', '物料档案', formatCount(data?.materialRecords, '条'), source),
    metricOf('overview-inventory', '库存记录', formatCount(data?.inventoryRecords, '条'), source),
    metricOf('overview-customers', '客户档案', formatCount(data?.customerRecords, '条'), source),
    metricOf('overview-missing-contacts', '联系方式缺失客户', formatCount(data?.missingContacts, '条'), source),
    metricOf('overview-work-centers', '工作中心', formatCount(data?.workCenters, '条'), source),
    metricOf('overview-tasks', '项目任务记录', formatCount(data?.taskRecords, '条'), source),
    metricOf('overview-risks', '项目风险记录', formatCount(data?.riskRecords, '条'), source),
    metricOf('overview-users', '系统用户记录', formatCount(data?.userRecords, '条'), source),
  ]
  return {
    id: 'overview',
    title: '经营分析汇总',
    state,
    note: '口径：经营分析按当前员工授权读取各模块记录数；单模块失败字段留空，不填零。',
    metrics: items,
  }
}

/** 构造 B/C 档待接入指标。 */
function buildPendingMetrics(): readonly MetricModel[] {
  const dashboardSource = '业务域看板（domain/tab/items 枚举待确认）'
  const companySource = '暂无公司级汇总接口'
  return [
    { id: 'pending-dashboards', label: 'dashboards/{domain} 业务域看板', field: pendingField('schema-pending', dashboardSource) },
    { id: 'pending-revenue', label: '公司级营业收入', field: pendingField('not-connected', companySource) },
    { id: 'pending-profit', label: '公司级利润', field: pendingField('not-connected', companySource) },
    { id: 'pending-cash-flow', label: '公司级现金流', field: pendingField('not-connected', companySource) },
    { id: 'pending-receivable', label: '应收账龄 / 回款率', field: pendingField('not-connected', companySource) },
  ]
}

/** 构造经营驾驶舱展示模型。 */
function buildCockpitModel(snapshot: ExecutiveSnapshot): CockpitModel {
  return {
    groups: [
      buildProjectGroup(snapshot.projectOperations),
      buildFinanceGroup(snapshot.finance),
      buildOverviewGroup(snapshot.overview),
    ],
    salesMonths: buildSalesMonthsModel(snapshot.overview),
    pending: buildPendingMetrics(),
    pendingNote: '口径：公司级营业收入、利润、现金流与应收账龄暂无正式汇总接口（C 类），dashboards/{domain} 需确认 domain/tab/items 枚举（B 类）；未接入项不填零、不编造。',
  }
}

/**
 * 构造我的工作台展示模型。
 * @param snapshot - 已加载快照。
 * @param decisions - 复用决策队列展示模型。
 * @returns 我的工作台展示模型。
 */
export function buildHomeMineModel(snapshot: ExecutiveSnapshot, decisions: DecisionsModel): HomeMineModel {
  return {
    profile: buildProfileModel(snapshot.profile),
    briefing: buildBriefingModel(snapshot.briefing),
    decisions,
  }
}

/**
 * 构造经营驾驶舱展示模型。
 * @param snapshot - 已加载快照。
 * @returns 经营驾驶舱展示模型。
 */
export function buildCockpitViewModel(snapshot: ExecutiveSnapshot): CockpitModel {
  return buildCockpitModel(snapshot)
}
