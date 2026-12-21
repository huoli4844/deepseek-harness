/** 薪酬科目明细视图模型：关联工资科目、员工工资明细与工资批次，展示科目金额与来源。 */
import {
  fieldDisplay, formatCents, numericValue, referenceLabel, rowId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import type { HrDeepStat, HrPayrollComponentRow, HrPayrollComponentsModel } from './hr-performance-deep-model.ts'

const EMPTY = '— — —'

/** 薪酬科目明细输入：各资源数据块可能因权限或失败而缺失。 */
export interface HrPayrollComponentsInput {
  readonly items?: readonly HrRecordRow[] | undefined
  readonly components?: readonly HrRecordRow[] | undefined
  readonly runs?: readonly HrRecordRow[] | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly period?: string | undefined
}

function personOrDash(schema: HrResourceSchema | undefined, row: HrRecordRow, field: string, prefix: string): string {
  const reference = referenceLabel(row, field)
  if (reference !== undefined) return reference
  const value = fieldDisplay(schema, row, field)
  if (value === undefined || value === '') return '—'
  return value.startsWith(prefix) ? value : `${prefix} #${value}`
}

function stateLabel(schema: HrResourceSchema | undefined, row: HrRecordRow): string {
  return statusText(schema, row) ?? statusRaw(schema, row) ?? '状态未知'
}

function moneyText(value: unknown): string {
  const formatted = formatCents(value)
  return formatted === undefined ? '—' : `${formatted} 元`
}

function stat(id: string, label: string, value: string, note: string, tone: HrDeepStat['tone']): HrDeepStat {
  return { id, label, value, note, tone }
}

/**
 * 生成薪酬科目明细模型；按非作废科目汇总金额，缺明细或权限受限时保留占位。
 * @param input - 员工工资明细、工资科目、工资批次与 schema。
 * @returns 薪酬科目明细视图模型。
 */
export function hrPayrollComponents(input: HrPayrollComponentsInput): HrPayrollComponentsModel {
  const itemSchema = input.schemaMap['payroll-items']
  const componentSchema = input.schemaMap['payroll-components']
  const runSchema = input.schemaMap['payroll-runs']
  const period = input.period === undefined || input.period === '' ? undefined : input.period
  const runs = input.runs === undefined ? undefined
    : period === undefined ? input.runs
      : input.runs.filter(row => scalarText(row.period)?.slice(0, 7) === period)
  const runsById = new Map((runs ?? []).flatMap((row) => {
    const id = rowId(row)
    return id === undefined ? [] : [[id, row] as const]
  }))
  const itemsAll = input.items
  const items = itemsAll === undefined ? undefined
    : period === undefined ? itemsAll
      : itemsAll.filter((row) => {
        const runId = scalarText(row.run_id)
        return runId !== undefined && runsById.has(runId)
      })
  const itemsById = new Map((items ?? []).flatMap((row) => {
    const id = rowId(row)
    return id === undefined ? [] : [[id, row] as const]
  }))
  const components = input.components === undefined ? undefined
    : period === undefined || items === undefined ? input.components
      : input.components.filter((row) => {
        const itemId = scalarText(row.payroll_item_id)
        return itemId !== undefined && itemsById.has(itemId)
      })
  const valid = components?.filter(row => statusRaw(componentSchema, row) !== 'VOIDED')
  const voided = components?.filter(row => statusRaw(componentSchema, row) === 'VOIDED').length
  const unmatched = components === undefined || items === undefined ? undefined
    : components.filter(row => !itemsById.has(scalarText(row.payroll_item_id) ?? '')).length
  const validTotal = valid === undefined || valid.length === 0 ? undefined
    : valid.every(row => numericValue(row.amount_cents) !== undefined)
      ? formatCents(valid.reduce((sum, row) => sum + (numericValue(row.amount_cents) ?? 0), 0))
      : undefined
  const stats: readonly HrDeepStat[] = [
    stat('components', '科目记录', components === undefined ? EMPTY : String(components.length),
      '当前可见工资科目记录总数', components === undefined ? 'neutral' : 'accent'),
    stat('valid', '有效科目', valid === undefined ? EMPTY : String(valid.length),
      '状态不是已作废的工资科目', valid === undefined ? 'neutral' : 'accent'),
    stat('voided', '作废科目', voided === undefined ? EMPTY : String(voided),
      '状态为已作废的工资科目', voided !== undefined && voided > 0 ? 'warn' : 'neutral'),
    stat('total', '科目金额合计', validTotal === undefined ? EMPTY : `${validTotal} 元`,
      valid === undefined ? '工资科目数据不可用'
        : valid.length === 0 ? '暂无有效科目记录'
          : validTotal === undefined ? '存在缺金额科目，不汇总' : '不含已作废科目',
      validTotal === undefined ? 'neutral' : 'accent'),
    stat('unmatched', '未匹配明细科目', unmatched === undefined ? EMPTY : String(unmatched),
      unmatched === undefined ? '员工工资明细或科目数据不可用' : '未匹配到当前可见员工工资明细的科目',
      unmatched !== undefined && unmatched > 0 ? 'warn' : 'neutral'),
  ]
  const rows: readonly HrPayrollComponentRow[] = (components ?? []).map((row, index) => {
    const item = itemsById.get(scalarText(row.payroll_item_id) ?? '')
    const run = item === undefined ? undefined : runsById.get(scalarText(item.run_id) ?? '')
    const period = run === undefined ? undefined : scalarText(run.period)?.slice(0, 7)
    const runNo = run === undefined ? undefined : fieldDisplay(runSchema, run, 'run_no') ?? scalarText(run.run_no) ?? rowId(run)
    const runLabel = run === undefined ? '—' : [period, runNo].filter((part): part is string => part !== undefined && part !== '').join(' · ') || '—'
    return {
      id: rowId(row) ?? `component-${String(index)}`,
      componentName: fieldDisplay(componentSchema, row, 'component_name') ?? scalarText(row.component_name) ?? '—',
      componentCode: scalarText(row.component_code) ?? '—',
      amount: moneyText(row.amount_cents),
      sourceType: fieldDisplay(componentSchema, row, 'source_type') ?? scalarText(row.source_type) ?? '—',
      sourceRef: scalarText(row.source_ref) ?? '未填写',
      employee: item === undefined ? '—' : personOrDash(itemSchema, item, 'employee_id', '员工'),
      runLabel,
      status: stateLabel(componentSchema, row),
      statusRaw: statusRaw(componentSchema, row) ?? '',
      unmatched: item === undefined,
    }
  })
  const issues: string[] = []
  if (components === undefined) issues.push('工资科目数据不可用')
  if (items === undefined) issues.push('员工工资明细数据不可用，科目归属无法核对')
  if (voided !== undefined && voided > 0) issues.push(`${String(voided)} 条工资科目已作废`)
  if (unmatched !== undefined && unmatched > 0) issues.push(`${String(unmatched)} 条工资科目未匹配到当前可见工资明细`)
  const riskNote = issues.length > 0 ? `${issues.join('；')}。`
    : (components?.length ?? 0) === 0 ? '暂无工资科目记录。'
      : '当前工资科目均匹配到可见工资明细，未发现作废科目。'
  return {
    stats,
    rows,
    riskNote,
    note: '工资科目按工资科目、员工工资明细与工资批次资源字段只读展示；科目重算、作废与发薪前锁定由后台流程处理。',
  }
}
