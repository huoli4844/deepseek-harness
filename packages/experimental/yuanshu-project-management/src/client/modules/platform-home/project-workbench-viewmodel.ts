/** 项目管理工作台展示计算：指标、个人待办、关注事项与受控文档表格；纯函数，不访问网络或 React。 */
import { formatBeijingDateTime } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectHome, ProjectHomeMetrics } from './project-home-model.ts'
import { effectiveProjectMetrics } from './project-metrics.ts'
import type { ProjectRecord } from './project-detail-model.ts'
import type {
  AttentionView, ControlledDocumentsResult, EquipmentHoursResult, MetricView, PersonalCounts, PersonalRow, PersonalSection,
  PersonalWorkbenchView,
} from './project-workbench-model.ts'
import { CONTROLLED_DOCUMENTS_PAGE_SIZE } from './project-workbench-source.ts'
import { projectRecord } from './project-management-source.ts'
import { field } from './project-detail-viewmodel.ts'
import type { ManagementColumn, ManagementRow } from './project-management-model.ts'

/** 项目工作台聚合指标的数据来源名称，展示层占位与说明共用。 */
export const ANALYSIS_SOURCE = '项目卡与项目统计'
/** 个人待办字段的数据来源名称，展示层占位与说明共用。 */
export const PERSONAL_SOURCE = '我的事项'
const TASK_STATS: readonly (readonly [string, string])[] = [
  ['合计', 'total'], ['待处理', 'pending'], ['进行中', 'in_progress'], ['已完成', 'completed'], ['已逾期', 'overdue'], ['已取消', 'cancelled'],
]

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function record(value: unknown): ProjectRecord | undefined {
  return projectRecord(value) ? value : undefined
}

function textValue(row: ProjectRecord, ...keys: readonly string[]): string | undefined {
  const value = field(row, ...keys)
  return value === undefined ? undefined : String(value)
}

function recordsOf(value: unknown): readonly ProjectRecord[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.flatMap(item => (projectRecord(item) ? [item] : []))
}

function countText(value: unknown, unit: string): string | undefined {
  const number = finiteNumber(value)
  return number === undefined ? undefined : `${number.toLocaleString('zh-CN')} ${unit}`
}

function amountText(value: unknown): string | undefined {
  const number = finiteNumber(value)
  return number === undefined ? undefined : `¥${number.toLocaleString('zh-CN')}`
}

function numberText(value: unknown): string | undefined {
  const number = finiteNumber(value)
  return number === undefined ? undefined : number.toLocaleString('zh-CN')
}

/** 将项目卡聚合指标映射为分析卡片；优先使用宿主统计，缺失时只从已加载项目卡补齐可核对指标。 */
export function projectAnalysisMetrics(
  metrics: ProjectHomeMetrics | undefined,
  projects?: readonly ProjectCardData[],
): readonly MetricView[] {
  const actual = effectiveProjectMetrics(metrics, projects)
  const metric = (
    key: keyof ProjectHomeMetrics, label: string, format: (value: unknown) => string | undefined, hint?: string,
  ): MetricView => {
    const value = actual === undefined ? undefined : format(actual[key])
    return {
      key, label, value,
      ...(hint === undefined ? {} : { hint }), status: value === undefined ? 'pending' : 'ready', source: ANALYSIS_SOURCE,
    }
  }
  const done = finiteNumber(actual?.milestoneDone)
  const total = finiteNumber(actual?.milestoneTotal)
  const milestones = done === undefined || total === undefined
    ? undefined : `${done.toLocaleString('zh-CN')} / ${total.toLocaleString('zh-CN')} 项`
  const avgProgress = finiteNumber(actual?.avgProgress)
  return [
    metric('total', '在管项目', value => countText(value, '个'), '当前授权可见的项目数量'),
    metric('active', '进行中项目', value => countText(value, '个'), '状态为进行中的项目'),
    metric('completed', '已完成项目', value => countText(value, '个'), '状态为已完成的项目'),
    metric('riskHigh', '高风险项目', value => countText(value, '个'), '风险等级为高的项目'),
    metric('riskMedium', '中风险项目', value => countText(value, '个'), '风险等级为中的项目'),
    { key: 'avgProgress', label: '平均进度', value: avgProgress === undefined ? undefined : `${avgProgress}%`,
      status: avgProgress === undefined ? 'pending' : 'ready', source: ANALYSIS_SOURCE },
    { key: 'milestones', label: '里程碑完成', value: milestones,
      status: milestones === undefined ? 'pending' : 'ready', source: ANALYSIS_SOURCE },
    metric('overdueMilestones', '逾期里程碑', value => countText(value, '项')),
    metric('overdueProjects', '涉及逾期项目', value => countText(value, '个')),
    metric('contractTotal', '合同总额', amountText),
    metric('budgetTotal', '预算总额', amountText),
    metric('actualTotal', '实际成本', amountText),
    metric('laborHours', '累计工时', value => countText(value, '小时')),
    metric('laborCost', '工时成本', amountText),
  ]
}

/**
 * 生成项目分析暂未开放指标说明；已开放指标只在指标卡展示，不在本区重复。
 * @returns 暂未开放指标的标签、口径说明与数据状态。
 */
export function projectAnalysisBoundaries(): readonly AttentionView[] {
  return [
    { key: 'health', label: '项目健康度/毛利', hint: '跨项目健康度与毛利需财务与项目联合统计，当前暂不展示', status: 'not-connected', source: '财务与项目联合统计' },
    { key: 'trend', label: '项目任务完成趋势', hint: '跨项目任务完成趋势需统一统计口径与历史记录，当前暂不展示', status: 'not-connected', source: '跨项目任务统计' },
  ]
}

function contextOf(kind: string, pairs: readonly (readonly [string, string | undefined])[]): string {
  const parts = pairs.filter(([, value]) => value !== undefined && value !== '').map(([label, value]) => `${label}：${value}`)
  return parts.length === 0 ? kind : `${kind}｜${parts.join('；')}`
}

function rowTitle(code: string | undefined, title: string | undefined): string {
  const parts = [code, title].filter((value): value is string => value !== undefined && value !== '')
  return parts.length === 0 ? '— — —' : parts.join(' · ')
}

function taskRow(item: ProjectRecord, index: number): PersonalRow {
  const title = textValue(item, 'name', 'title')
  const code = textValue(item, 'code')
  const project = textValue(item, 'project_name')
  const owner = textValue(item, 'owner_name')
  const deadline = textValue(item, 'plan_end')
  const status = textValue(item, 'status')
  return {
    key: `tasks-${code ?? index}`,
    title: rowTitle(code, title),
    projectName: project,
    fields: [
      { label: '任务名称', value: title }, { label: '任务编码', value: code }, { label: '项目', value: project },
      { label: '负责人', value: owner }, { label: '计划结束', value: deadline }, { label: '状态', value: status },
    ],
    context: contextOf('我的任务', [['任务', rowTitle(code, title)], ['项目', project], ['负责人', owner], ['计划结束', deadline], ['状态', status]]),
  }
}

function riskRow(item: ProjectRecord, index: number): PersonalRow {
  const title = textValue(item, 'title')
  const code = textValue(item, 'risk_code')
  const project = textValue(item, 'project_name')
  const owner = textValue(item, 'handler_name')
  const deadline = textValue(item, 'deadline')
  const status = textValue(item, 'status')
  return {
    key: `risks-${code ?? index}`,
    title: rowTitle(code, title),
    projectName: project,
    fields: [
      { label: '风险事项', value: title }, { label: '风险编号', value: code }, { label: '项目', value: project },
      { label: '负责人', value: owner }, { label: '处理期限', value: deadline }, { label: '状态', value: status },
    ],
    context: contextOf('我的风险', [['风险', rowTitle(code, title)], ['项目', project], ['负责人', owner], ['处理期限', deadline], ['状态', status]]),
  }
}

function gateRow(item: ProjectRecord, index: number): PersonalRow {
  const name = textValue(item, 'name', 'gate_name')
  const project = textValue(item, 'project_name')
  const planDate = textValue(item, 'plan_date')
  const owner = textValue(item, 'owner_name')
  const status = textValue(item, 'status')
  return {
    key: `gates-${index}`,
    title: rowTitle(undefined, name),
    projectName: project,
    fields: [
      { label: '门禁名称', value: name }, { label: '项目', value: project }, { label: '计划日期', value: planDate },
      { label: '负责人', value: owner }, { label: '状态', value: status },
    ],
    context: contextOf('我的门禁', [['门禁', name], ['项目', project], ['计划日期', planDate], ['负责人', owner], ['状态', status]]),
  }
}

function milestoneRow(item: ProjectRecord, index: number): PersonalRow {
  const name = textValue(item, 'name')
  const project = textValue(item, 'project_name')
  const planDate = textValue(item, 'plan_date')
  const owner = textValue(item, 'owner_name')
  const status = textValue(item, 'status')
  return {
    key: `milestones-${index}`,
    title: rowTitle(undefined, name),
    projectName: project,
    fields: [
      { label: '里程碑', value: name }, { label: '项目', value: project }, { label: '计划日期', value: planDate },
      { label: '负责人', value: owner }, { label: '状态', value: status },
    ],
    context: contextOf('我的里程碑', [['里程碑', name], ['项目', project], ['计划日期', planDate], ['负责人', owner], ['状态', status]]),
  }
}

function section(key: PersonalSection['key'], title: string, value: unknown, build: (item: ProjectRecord, index: number) => PersonalRow): PersonalSection {
  const items = recordsOf(value)
  return { key, title, state: items === undefined ? 'unavailable' : 'available', rows: items?.map(build) ?? [] }
}

/** 解析工作台返回的个人待办字段；未返回的字段标注不可用，不把项目聚合指标当作个人待办。 */
export function personalWorkbenchView(home: ProjectHome): PersonalWorkbenchView {
  const stats = record(home.my_task_stats)
  const sections: readonly PersonalSection[] = [
    section('tasks', '我的任务', home.my_tasks, taskRow),
    section('risks', '我的风险', home.risks, riskRow),
    section('gates', '我的门禁', home.gates, gateRow),
    section('milestones', '我的里程碑', home.milestones, milestoneRow),
  ]
  return {
    stats: stats === undefined ? [] : TASK_STATS.map(([label, key]) => ({ label, value: numberText(stats[key]) })),
    statsAvailable: stats !== undefined,
    sections,
    hasPersonalField: sections.some(item => item.state === 'available'),
  }
}

/**
 * 汇总我的事项各分组的数量文案，未返回的分组标注暂未提供。
 * @param sections - 我的事项分组。
 * @returns 各分组数量文案。
 */
export function personalSectionCounts(sections: readonly PersonalSection[]): PersonalCounts {
  const text = (key: PersonalSection['key']): string => {
    const section = sections.find(item => item.key === key)
    return section === undefined || section.state !== 'available' ? '暂未提供' : `${section.rows.length} 项`
  }
  return { tasks: text('tasks'), risks: text('risks'), gates: text('gates'), milestones: text('milestones') }
}

/** 生成选中项目带入项目助手的上下文，只包含实际存在字段。 */
export function projectAssistantContext(card: ProjectCardData): string {
  return contextOf('当前项目', [
    ['项目', `${card.code} ${card.name}`], ['阶段', card.stage], ['状态', card.status],
    ['风险等级', card.riskLevel], ['进度', card.progressPercent === undefined ? undefined : `${card.progressPercent}%`],
  ])
}

/** 生成项目分析带入项目助手的上下文，只包含实际返回或可由项目卡核对的指标值。 */
export function analysisAssistantContext(
  metrics: ProjectHomeMetrics | undefined,
  projects?: readonly ProjectCardData[],
): string {
  const entries = projectAnalysisMetrics(metrics, projects)
    .flatMap(item => item.value === undefined ? [] : [`${item.label}：${item.value}`])
  return entries.length === 0 ? '项目分析指标' : `项目分析｜${entries.join('；')}`
}

/** 受控文档表格列：仅展示已核实的编号与名称。 */
export const controlledDocumentColumns: readonly ManagementColumn[] = [
  { key: 'code', label: '文档编号', width: 200 },
  { key: 'name', label: '文档名称', width: 280 },
]

/** 将受控文档结果转换为分页表格行。 */
export function controlledDocumentRows(result: ControlledDocumentsResult | undefined): readonly ManagementRow[] {
  return (result?.rows ?? []).map(row => ({ key: row.id, cells: { code: row.code, name: row.name } }))
}

/** 按每页条数计算受控文档服务端分页总页数；缺总数时不推算。 */
export function controlledDocumentPageCount(total: number | undefined): number | undefined {
  return total === undefined ? undefined : Math.max(1, Math.ceil(total / CONTROLLED_DOCUMENTS_PAGE_SIZE))
}

/** 设备工时表格列：仅展示设备工时接口正式字段。 */
export const equipmentHourColumns: readonly ManagementColumn[] = [
  { key: 'equipmentId', label: '设备标识' },
  { key: 'stepId', label: '步骤标识' },
  { key: 'start', label: '开始时间' },
  { key: 'end', label: '结束时间' },
  { key: 'minutes', label: '工时（分钟）' },
  { key: 'reason', label: '原因', width: 220 },
]

function equipmentTimeText(value: string | undefined): string | undefined {
  return value === undefined ? undefined : formatBeijingDateTime(value) ?? value
}

/**
 * 将设备工时结果转换为表格行；缺字段保持空值由表格占位。
 * @param result - 设备工时读取结果。
 * @returns 设备工时表格行。
 */
export function equipmentHourRows(result: EquipmentHoursResult | undefined): readonly ManagementRow[] {
  return (result?.items ?? []).map(item => ({
    key: item.id,
    cells: {
      equipmentId: item.equipmentId,
      stepId: item.stepId,
      start: equipmentTimeText(item.start),
      end: equipmentTimeText(item.end),
      minutes: item.minutes,
      reason: item.reason,
    },
  }))
}
