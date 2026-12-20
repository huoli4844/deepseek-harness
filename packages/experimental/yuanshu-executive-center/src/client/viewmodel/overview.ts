/**
 * 经营总览视图模型：业务域总览、业务流程计数说明与经营分析汇总。
 *
 * 纯函数，不依赖 React 或网络；只展示真实可读指标，缺口字段使用 B/C 占位。
 */
import type { ExecutiveSnapshot, RawOperatingOverview } from '../model.ts'
import type { DomainCardModel, MetricModel, OverviewModel } from '../view-model.ts'
import { DOMAIN_CATALOG } from './domains.ts'
import {
  SOURCES,
  buildSalesMonthsModel,
  formatAmount,
  formatCount,
  formatPercent,
  metricOf,
  pendingField,
  sectionOf,
} from './metrics.ts'

/** 取经营分析字段的格式化值。 */
function overviewCount(data: RawOperatingOverview | undefined, key: keyof RawOperatingOverview, unit: string): string | undefined {
  const value = data?.[key]
  return typeof value === 'number' ? formatCount(value, unit) : undefined
}

/** 为采购、物资、人力业务域构造经营分析指标。 */
function overviewDomainMetrics(id: string, data: RawOperatingOverview | undefined): readonly MetricModel[] {
  if (id === 'procurement') {
    return [
      metricOf('domain-procurement-suppliers', '供应商档案', overviewCount(data, 'supplierRecords', '家'), SOURCES.overview),
      metricOf('domain-procurement-pending', '待准入供应商', overviewCount(data, 'pendingSuppliers', '家'), SOURCES.overview),
    ]
  }
  if (id === 'material') {
    return [
      metricOf('domain-material-materials', '物料档案', overviewCount(data, 'materialRecords', '条'), SOURCES.overview),
      metricOf('domain-material-inventory', '库存记录', overviewCount(data, 'inventoryRecords', '条'), SOURCES.overview),
    ]
  }
  if (id === 'quality') {
    return [
      metricOf('domain-quality-inspections', '检验记录数', overviewCount(data, 'inspectionRecords', '条'), SOURCES.overview),
      metricOf('domain-quality-ncm', '不合格品单数', overviewCount(data, 'ncmOrders', '条'), SOURCES.overview),
      metricOf('domain-quality-exceptions', '质量异常数', overviewCount(data, 'qualityExceptions', '条'), SOURCES.overview),
    ]
  }
  return [
    metricOf('domain-human-users', '系统用户记录', overviewCount(data, 'userRecords', '条'), SOURCES.overview),
    metricOf('domain-human-headcount', '全部在职', overviewCount(data, 'employeeHeadcount', '人'), SOURCES.overview),
    metricOf('domain-human-departures', '本月离职', overviewCount(data, 'monthlyDepartures', '人'), SOURCES.overview),
    metricOf('domain-human-contract-due', '合同 60 天内到期', overviewCount(data, 'contractDue60', '份'), SOURCES.overview),
  ]
}

/** 构造单个业务域卡片。 */
function buildDomainCard(snapshot: ExecutiveSnapshot, id: string): DomainCardModel {
  const entry = DOMAIN_CATALOG.find(item => item.id === id)
  if (entry === undefined) throw new Error(`未知业务域：${id}`)
  if (id === 'finance') {
    const state = sectionOf(snapshot.finance)
    const data = snapshot.finance.state === 'ready' ? snapshot.finance.data : undefined
    return {
      ...entry,
      state,
      note: entry.note,
      metrics: state !== 'ready' ? [] : [
        metricOf('domain-finance-projects', '授权项目数', formatCount(data?.projectCount, '个'), SOURCES.finance),
        metricOf('domain-finance-contract', '合同金额', formatAmount(data?.contractAmount), SOURCES.finance),
        metricOf('domain-finance-budget', '预算总额', formatAmount(data?.budgetTotal), SOURCES.finance),
        metricOf('domain-finance-cost', '累计成本', formatAmount(data?.actualCost), SOURCES.finance),
        metricOf('domain-finance-margin', '毛利率', formatPercent(data?.grossMarginRate), SOURCES.finance),
      ],
    }
  }
  if (id === 'project') {
    const state = sectionOf(snapshot.projectOperations)
    const metrics = snapshot.projectOperations.state === 'ready' ? snapshot.projectOperations.data.metrics : undefined
    return {
      ...entry,
      state,
      note: entry.note,
      metrics: state !== 'ready' ? [] : [
        metricOf('domain-project-total', '项目总数', formatCount(metrics?.total, '个'), SOURCES.projectOperations),
        metricOf('domain-project-active', '进行中项目', formatCount(metrics?.active, '个'), SOURCES.projectOperations),
        metricOf('domain-project-risk', '高风险项目', formatCount(metrics?.riskHigh, '个'), SOURCES.projectOperations),
        metricOf('domain-project-overdue', '逾期节点', formatCount(metrics?.overdueMilestones, '个'), SOURCES.projectOperations),
        metricOf('domain-project-overdue-projects', '逾期项目', formatCount(metrics?.overdueProjects, '个'), SOURCES.projectOperations),
      ],
    }
  }
  const state = sectionOf(snapshot.overview)
  const data = snapshot.overview.state === 'ready' ? snapshot.overview.data : undefined
  return {
    ...entry,
    state,
    note: entry.note,
    metrics: state !== 'ready' ? [] : overviewDomainMetrics(id, data),
  }
}

/** 构造经营分析额外可读字段。 */
function buildOperatingExtras(snapshot: ExecutiveSnapshot): readonly MetricModel[] {
  if (snapshot.overview.state !== 'ready') return []
  const data = snapshot.overview.data
  return [
    metricOf('extras-customers', '客户档案', overviewCount(data, 'customerRecords', '条'), SOURCES.overview),
    metricOf('extras-missing-contacts', '联系方式缺失客户', overviewCount(data, 'missingContacts', '条'), SOURCES.overview),
    metricOf('extras-work-centers', '工作中心', overviewCount(data, 'workCenters', '条'), SOURCES.overview),
    metricOf('extras-tasks', '项目任务记录', overviewCount(data, 'taskRecords', '条'), SOURCES.overview),
    metricOf('extras-risks', '项目风险记录', overviewCount(data, 'riskRecords', '条'), SOURCES.overview),
  ]
}

/**
 * 构造经营总览展示模型。
 * @param snapshot - 已加载快照。
 * @returns 经营总览展示模型。
 */
export function buildOverviewViewModel(snapshot: ExecutiveSnapshot): OverviewModel {
  return {
    domains: DOMAIN_CATALOG.map(entry => buildDomainCard(snapshot, entry.id)),
    operatingState: sectionOf(snapshot.overview),
    operatingExtras: buildOperatingExtras(snapshot),
    operatingNote: '口径：经营分析按当前员工授权读取各模块记录数；单模块失败字段留空，不填零。',
    salesMonths: buildSalesMonthsModel(snapshot.overview),
    flowPlaceholder: pendingField('schema-pending', SOURCES.flowCounts),
    flowNote: '业务流程节点数量已由各岗位工作台的业务流程图谱按流程读取（business-flows/{key}/counts）；经营总览尚未确定跨流程汇总口径，此处不展示或伪造汇总计数（B 类）。',
  }
}
