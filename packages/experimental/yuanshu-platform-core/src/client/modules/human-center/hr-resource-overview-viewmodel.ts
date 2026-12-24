/** 人力单据资源概览视图模型：指标中文标签、数值格式与状态分布翻译。 */
import type { HrResourceOverview } from './hr-resource-overview-model.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'

/** 指标展示行；缺失值保留占位符。 */
export interface HrResourceOverviewMetricView {
  readonly key: string
  readonly label: string
  readonly value: string
}

/** 状态分布展示行；状态标签优先取当前资源契约。 */
export interface HrResourceOverviewStageView {
  readonly key: string
  readonly label: string
  readonly count: string
}

const METRIC_LABELS: Readonly<Record<string, string>> = {
  total: '记录总数',
  'contract-due': '合同到期',
  'contract-due-60': '60 天内合同到期',
  'pending-handover': '待交接',
  'closed-offboarding': '已关闭离职',
  'pending-review': '待评估',
  'overdue-review': '评估逾期',
  'monthly-completed': '本月完成',
  completed: '已完成',
  overdue: '已逾期',
  pending: '待处理',
  today: '今日',
  'pending-offer': '待发录用',
  interviewing: '面试中',
  'monthly-hires': '本月入职',
  stale: '长期停滞',
  cycle_days: '招聘周期（天）',
  'approval-overdue': '审批逾期',
  expiring: '临近到期',
  upcoming: '临近事项',
  'in-approval': '审批中',
  'feedback-overdue': '反馈逾期',
  'feedback-pending': '待反馈',
  'annual-plan-review': '年度目标复盘',
  'probation-overdue': '试用期评估逾期',
  'probation-due-month': '本月待转正',
  'changes-month': '本月异动',
  'departures-month': '本月离职',
  'succession-gap': '继任缺口',
}

/**
 * 把概览指标转换为展示行；未知指标保留原键名，缺失值显示占位符。
 * @param overview - 资源概览数据。
 * @returns 指标展示行。
 */
export function hrResourceOverviewMetrics(overview: HrResourceOverview): readonly HrResourceOverviewMetricView[] {
  return overview.metrics.map(metric => ({
    key: metric.key,
    label: METRIC_LABELS[metric.key] ?? metric.key,
    value: metric.value === null ? '—' : metric.value.toLocaleString('zh-CN'),
  }))
}

/**
 * 把状态分布转换为展示行；状态中文名优先取资源契约的 status_labels。
 * @param overview - 资源概览数据。
 * @param schema - 当前资源表单契约。
 * @returns 状态分布展示行。
 */
export function hrResourceOverviewStages(overview: HrResourceOverview,
  schema: HrResourceSchema | undefined): readonly HrResourceOverviewStageView[] {
  return overview.stages.map(stage => ({
    key: stage.status,
    label: schema?.statusLabels[stage.status] ?? stage.status,
    count: stage.count.toLocaleString('zh-CN'),
  }))
}
