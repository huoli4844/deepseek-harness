/** 项目经理关注的信息投影；只处理正式字段，不请求网络、不依赖 React。 */
import type { ProjectRecord } from './project-detail-model.ts'
import type { ManagementColumn, ManagementResource, ManagementResult, ManagementRow } from './project-management-model.ts'
import type { ProjectCardData } from './ProjectCardList.tsx'
import { projectRecord } from './project-management-source.ts'
import { field, items } from './project-detail-viewmodel.ts'
import { formatBeijingDateTime } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 表头均对应当前 Swagger 的请求字段或数据库有效字段。 */
export const managementColumns: Readonly<Record<Exclude<ManagementResource, 'overview'>, readonly ManagementColumn[]>> = {
  tasks: [{ key: 'name', label: '任务', width: 200 }, { key: 'owner_user_id', label: '负责人' },
    { key: 'plan_start', label: '计划开始' }, { key: 'plan_end', label: '计划完成' },
    { key: 'progress_percent', label: '进度（%）' }, { key: 'status', label: '状态', dictionary: 'ss_project_task_status' },
    { key: 'risk_level', label: '风险等级', dictionary: 'ss_project_risk_level' }, { key: 'deliverables', label: '交付物', width: 220 }],
  risks: [{ key: 'title', label: '风险事项', width: 220 }, { key: 'risk_level', label: '风险等级', dictionary: 'ss_project_risk_level' },
    { key: 'handler_user_id', label: '处理人' }, { key: 'deadline', label: '处理期限' },
    { key: 'status', label: '状态', dictionary: 'ss_project_risk_status' }, { key: 'mitigation_plan', label: '应对措施', width: 240 }],
  changes: [{ key: 'title', label: '变更事项', width: 220 }, { key: 'reason', label: '变更原因', width: 220 },
    { key: 'impact_scope', label: '影响范围' }, { key: 'impact_cost', label: '影响成本' },
    { key: 'impact_schedule_days', label: '影响工期（天）' }, { key: 'status', label: '状态', dictionary: 'ss_project_change_status' }],
  deliveries: [{ key: 'deliverables', label: '交付物', width: 240 }, { key: 'customer_receiver', label: '客户接收人' },
    { key: 'planned_date', label: '计划交付' }, { key: 'actual_date', label: '实际交付' },
    { key: 'status', label: '状态', dictionary: 'ss_project_delivery_status' }, { key: 'remark', label: '备注', width: 220 }],
  acceptances: [{ key: 'acceptance_date', label: '验收日期' }, { key: 'customer_signer', label: '客户签署人' },
    { key: 'internal_signer', label: '内部签署人' }, { key: 'result', label: '验收结果', dictionary: 'ss_project_acceptance_result' },
    { key: 'status', label: '状态', dictionary: 'ss_project_acceptance_status' },
    { key: 'issues', label: '遗留问题', width: 220 }, { key: 'rectification_due', label: '整改期限' }],
  milestones: [{ key: 'name', label: '里程碑', width: 220 }, { key: 'plan_date', label: '计划完成' },
    { key: 'owner_name', label: '负责人' }, { key: 'deliverables', label: '交付物', width: 220 },
    { key: 'status', label: '状态', dictionary: 'ss_project_milestone_status' }],
  gates: [{ key: 'name', keys: ['name', 'gate_name'], label: '门禁', width: 220 },
    { key: 'plan_date', label: '计划日期' }, { key: 'owner_name', label: '负责人' },
    { key: 'criteria', keys: ['criteria', 'description'], label: '通过标准', width: 240 },
    { key: 'status', keys: ['gate_status', 'status'], label: '状态', dictionary: 'shaoshi_gate_status' }],
}

/** 后台字典短时不可用时的常见字段中文兜底；未知编码仍按原规则标记未定义。 */
const DICTIONARY_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ss_project_risk_level: { critical: '严重', high: '高', medium: '中', low: '低' },
  ss_project_task_status: { pending: '待开始', in_progress: '进行中', completed: '已完成', blocked: '受阻', cancelled: '已取消' },
  ss_project_acceptance_result: { pending: '待定', passed: '通过', conditional: '有条件通过', failed: '不通过' },
  shaoshi_stage: {
    presale: '启动前期需求', initiation: '立项', plan: '规划', execution: '执行与监控',
    monitoring: '执行与监控', closure: '收尾',
  },
  shaoshi_status_59: { active: '有效/启用/执行中', cancelled: '已取消', completed: '已完成', paused: '已暂停', deleted: '已经删除' },
}

function nested(data: ProjectRecord | undefined, key: string): ProjectRecord | undefined {
  const value = data?.[key]
  return projectRecord(value) ? value : undefined
}

/**
 * 读取项目概览结果中的项目档案记录，供项目编辑入口预填字段。
 * @param result - 项目概览读取结果。
 * @returns 项目原始记录；未返回或结构不符合时返回 undefined。
 */
export function managementProjectRecord(result: ManagementResult): ProjectRecord | undefined {
  return nested(result.data, 'project')
}

/** 数值字符串同样按实际数值处理，空值及非有限值保持缺失。 */
export function managementNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

/** 人员标识列的业务化展示：未分配或无效标识显示未分配，其余显示账号编号。 */
function personCellText(value: unknown): string {
  const number = managementNumber(value)
  return number === undefined || number <= 0 ? '未分配' : `账号 #${number}`
}

/** 生成带正式字典标签的表格行，不改动后台记录。 */
export function managementRows(resource: Exclude<ManagementResource, 'overview'>, result: ManagementResult): readonly ManagementRow[] {
  return items(result.data).map((record, index) => ({ key: String(field(record, 'id') ?? index), record,
    cells: Object.fromEntries(managementColumns[resource].map((column) => {
      const value = column.keys === undefined ? field(record, column.key) : field(record, ...column.keys)
      if (column.key === 'owner_user_id' || column.key === 'handler_user_id') {
        return [column.key, personCellText(value)]
      }
      const label = column.dictionary === undefined || value === undefined ? undefined
        : result.dictionaries[column.dictionary]?.[String(value)] ?? DICTIONARY_LABELS[column.dictionary]?.[String(value)]
      const display = column.dictionary !== undefined && value !== undefined
        ? label ?? `未定义标签（${value}）` : typeof value === 'string' ? formatBeijingDateTime(value) ?? value : value
      return [column.key, display]
    })),
  }))
}

/** 汇总数量取后台总数，缺少总数时仅标识当前已加载量。 */
export function managementTotal(data: ProjectRecord | undefined): number | undefined {
  const total = managementNumber(data?.total)
  return total !== undefined && Number.isInteger(total) && total >= 0 ? total : undefined
}

/** 对当前页排序；不把局部排序伪装为后台全量排序。 */
export function managementSort(rows: readonly ManagementRow[], key: string, descending: boolean): readonly ManagementRow[] {
  return [...rows].sort((a, b) => (descending ? -1 : 1) * String(a.cells[key] ?? '').localeCompare(
    String(b.cells[key] ?? ''), 'zh-CN', { numeric: true }))
}

/**
 * 在当前已加载的记录中按关键词筛选，匹配任意已展示列。
 * @param rows - 当前已加载的表格行。
 * @param query - 关键词，空白时返回全部记录。
 * @returns 筛选后的记录行。
 */
export function managementFilter(rows: readonly ManagementRow[], query: string): readonly ManagementRow[] {
  const needle = query.trim().toLocaleLowerCase('zh-CN')
  if (needle === '') return rows
  return rows.filter(row => Object.values(row.cells)
    .some(value => value !== undefined && String(value).toLocaleLowerCase('zh-CN').includes(needle)))
}

/** 项目概览只展示可追溯的档案、里程碑和财务指标，不推断任务完成率。 */
export function managementOverview(card: ProjectCardData, result: ManagementResult) {
  const project = nested(result.data, 'project')
  const finance = result.finance
  const amount = (key: string) => {
    const value = managementNumber(finance?.[key])
    return value === undefined ? undefined : `${value.toLocaleString('zh-CN')} ${field(finance, 'currency') ?? '（币种未提供）'}`
  }
  const label = (dictionary: string, value: string | number | undefined) => value === undefined ? undefined
    : result.dictionaries[dictionary]?.[String(value)] ?? DICTIONARY_LABELS[dictionary]?.[String(value)]
      ?? `未定义标签（${value}）`
  const progress = managementNumber(project?.progress_percent) ?? card.progressPercent
  const budget = managementNumber(finance?.budget_total) ?? managementNumber(finance?.budget_amount)
  const actual = managementNumber(finance?.actual_cost)
  return {
    facts: [
      { label: '项目经理', value: card.managerName ?? (field(project, 'manager_user_id') === undefined
        ? undefined : `用户 ID：${field(project, 'manager_user_id')}`) },
      { label: '客户', value: field(nested(result.data, 'customer'), 'name') },
      { label: '当前阶段', value: label('shaoshi_stage', field(project, 'stage') ?? card.stage) },
      { label: '项目状态', value: label('shaoshi_status_59', field(project, 'status') ?? card.status) },
      { label: '计划开始', value: field(project, 'start_date') ?? card.startDate },
      { label: '计划完成', value: field(project, 'end_date') ?? card.endDate },
      { label: '实际开始', value: field(project, 'actual_start_date') },
      { label: '实际完成', value: field(project, 'actual_end_date') },
      { label: '项目风险等级', value: label('ss_project_risk_level', field(project, 'risk_level') ?? card.riskLevel) },
    ],
    metrics: [
      { label: '整体进度', value: progress === undefined ? undefined : `${progress}%` },
      { label: '预算执行率', value: budget !== undefined && budget > 0 && actual !== undefined ? `${(actual / budget * 100).toFixed(1)}%` : undefined },
      { label: '合同金额', value: amount('contract_amount') }, { label: '实际成本', value: amount('actual_cost') },
      { label: '预算金额', value: amount('budget_total') ?? amount('budget_amount') },
      { label: '已承诺成本', value: amount('committed_total') },
      { label: '预测成本', value: amount('forecast_total') }, { label: '毛利润', value: amount('gross_margin') },
    ],
    description: [
      { label: '项目目标', value: field(project, 'goals') }, { label: '项目范围', value: field(project, 'scope') },
      { label: '项目说明', value: field(project, 'description') },
    ],
    next: card.nextMilestone,
    overdue: card.overdueMilestones,
  }
}
