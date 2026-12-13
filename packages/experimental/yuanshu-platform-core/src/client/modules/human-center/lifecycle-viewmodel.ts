/** 根据员工生命周期看板的 stages、metrics 与 lifecycle 字段生成统计卡片；不访问网络。 */
import type { HrLifecycleOverview } from './lifecycle-source.ts'

/** 人力中心指标卡，value 缺失时显示占位。 */
export interface HrMetricCard {
  readonly label: string
  readonly value: string | undefined
  readonly source: string
}

interface MetricDefinition {
  readonly label: string
  readonly status?: string
  readonly metric?: string
  readonly kind?: 'headcount' | 'probationLoss'
}

const definitions: readonly MetricDefinition[] = [
  { label: '全部在职', kind: 'headcount' },
  { label: '待入职', status: 'PENDING_ONBOARD' },
  { label: '试用期', status: 'PROBATION' },
  { label: '正式在职', status: 'REGULAR' },
  { label: '变动中', status: 'CHANGING' },
  { label: '离职办理中', status: 'RESIGNING' },
  { label: '本月离职', metric: 'departures-month' },
  { label: '试用期在岗', status: 'PROBATION' },
  { label: '本月待转正', metric: 'probation-due-month' },
  { label: '试用期评估逾期', metric: 'probation-overdue' },
  { label: '合同 60 天内到期', metric: 'contract-due-60' },
  { label: '本月异动', metric: 'changes-month' },
  { label: '试用期流失率', kind: 'probationLoss' },
]

const headcountStatuses = ['PROBATION', 'REGULAR', 'CHANGING', 'RESIGNING']

function object(value: unknown): object | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined
}

function nonnegative(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

function count(value: unknown): string | undefined {
  const parsed = nonnegative(value)
  return parsed !== undefined && Number.isInteger(parsed) ? String(parsed) : undefined
}

function stageCount(stages: unknown, status: string): number | undefined {
  if (!Array.isArray(stages)) return undefined
  const entries: readonly unknown[] = stages
  const item: unknown = entries.find((entry) => {
    const row = object(entry)
    return row !== undefined && Reflect.get(row, 'status') === status
  })
  if (item === undefined) return 0
  const row = object(item)
  return row === undefined ? undefined : nonnegative(Reflect.get(row, 'count'))
}

function valueFor(overview: object, definition: MetricDefinition): string | undefined {
  const stages: unknown = Reflect.get(overview, 'stages')
  if (definition.status !== undefined) return count(stageCount(stages, definition.status))
  if (definition.metric !== undefined) {
    const metrics = object(Reflect.get(overview, 'metrics'))
    return metrics === undefined ? undefined : count(Reflect.get(metrics, definition.metric))
  }
  if (definition.kind === 'headcount') {
    const counts = headcountStatuses.map(status => stageCount(stages, status))
    return counts.every((value): value is number => value !== undefined)
      ? String(counts.reduce((sum, value) => sum + value, 0)) : undefined
  }
  if (definition.kind === 'probationLoss') {
    const lifecycle = object(Reflect.get(overview, 'lifecycle'))
    if (lifecycle === undefined) return undefined
    const hires = nonnegative(Reflect.get(lifecycle, 'recent_hires'))
    const losses = nonnegative(Reflect.get(lifecycle, 'probation_losses'))
    return hires !== undefined && hires > 0 && losses !== undefined
      ? `${(losses / hires * 100).toFixed(1)}%` : undefined
  }
  return undefined
}

/** 按 Web 看板的字段口径映射十三张卡，接口字段缺失时保留占位。 */
export function buildHrMetricCards(raw: HrLifecycleOverview): readonly HrMetricCard[] {
  const overview = object(raw)
  return definitions.map(definition => ({
    label: definition.label,
    value: overview === undefined ? undefined : valueFor(overview, definition),
    source: '员工生命周期概览',
  }))
}
