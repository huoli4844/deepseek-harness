/** 历史积压待办归档目标：只选择后台状态字典中明确存在的终态，不猜测或编造状态值。 */
import type { HrResourceSchema } from './hr-resource-model.ts'

/** 单条待办可写入的归档目标状态。 */
export interface HrTodoArchiveTarget {
  readonly field: string
  readonly value: string
  readonly label: string
}

/** 提交批量归档的单条记录。 */
export interface HrTodoArchiveEntry extends HrTodoArchiveTarget {
  readonly key: string
  readonly title: string
  readonly resource: string
  readonly recordId: string
}

/** 批量归档执行结果。 */
export interface HrTodoArchiveResult {
  readonly succeeded: number
  readonly failed: readonly { readonly title: string; readonly message: string }[]
}

const ARCHIVE_TARGET_VALUES: Readonly<Record<string, readonly string[]>> = {
  offboardings: ['CLOSED'],
  'offboarding-tasks': ['WAIVED', 'COMPLETED'],
  contracts: ['EXPIRED', 'TERMINATED'],
  'onboarding-tasks': ['WAIVED', 'COMPLETED'],
  'payroll-variance-tasks': ['RESOLVED', 'CLOSED', 'CANCELLED'],
  interviews: ['CANCELLED', 'COMPLETED'],
  offers: ['CANCELLED', 'WITHDRAWN', 'CLOSED'],
}

/**
 * 按资源状态字典选择可用的历史积压归档终态；没有配置或字典缺失时返回 undefined。
 * @param resource - 单据资源标识。
 * @param schema - 该资源的后台字段契约。
 * @returns 归档目标字段、状态值与中文标签。
 */
export function hrTodoArchiveTarget(resource: string, schema: HrResourceSchema | undefined): HrTodoArchiveTarget | undefined {
  if (schema === undefined || schema.statusField === undefined) return undefined
  const candidates = ARCHIVE_TARGET_VALUES[resource]
  if (candidates === undefined) return undefined
  for (const value of candidates) {
    const label = schema.statusLabels[value]
    if (label !== undefined) return { field: schema.statusField, value, label }
  }
  return undefined
}
