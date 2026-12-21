/** 人力办理视图统一筛选模型：关键字、状态、只看异常与总览风险下钻类型。 */
import type { HrResourceSchema } from './hr-resource-model.ts'

/** 办理视图统一筛选条件；issue 为空表示未从风险卡下钻。 */
export interface HrViewFilter {
  readonly keyword: string
  readonly status: string
  readonly onlyAbnormal: boolean
  readonly issue: string
}

/** 未设置任何筛选条件时的默认值。 */
export const EMPTY_HR_VIEW_FILTER: HrViewFilter = {
  keyword: '', status: '', onlyAbnormal: false, issue: '',
}

/** 工具栏下拉选项。 */
export interface HrViewFilterOption {
  readonly value: string
  readonly label: string
}

/**
 * 判断当前筛选条件是否激活任意一项。
 * @param filter - 当前筛选条件。
 * @returns 是否至少有一项筛选生效。
 */
export function hasHrViewFilter(filter: HrViewFilter): boolean {
  return filter.keyword.trim() !== '' || filter.status !== '' || filter.onlyAbnormal || filter.issue !== ''
}

/**
 * 判断关键字是否命中任意展示字段；关键字为空时始终命中。
 * @param keyword - 关键字输入。
 * @param fields - 参与匹配的展示字段。
 * @returns 是否命中。
 */
export function matchesHrKeyword(keyword: string, fields: readonly (string | undefined)[]): boolean {
  const term = keyword.trim().toLocaleLowerCase()
  if (term === '') return true
  return fields.some(field => (field ?? '').toLocaleLowerCase().includes(term))
}

/**
 * 由资源 schema 的状态字典生成状态下拉选项。
 * @param schema - 资源字段契约。
 * @returns 状态原值与中文标签选项。
 */
export function schemaStatusOptions(schema: HrResourceSchema | undefined): readonly HrViewFilterOption[] {
  if (schema === undefined) return []
  return Object.entries(schema.statusLabels).map(([value, label]) => ({ value, label }))
}

/**
 * 将状态原始值映射为过滤时比较的中文标签；未知值保留原值。
 * @param options - 状态下拉选项。
 * @param value - 状态原值。
 * @returns 中文标签或原值。
 */
export function statusFilterLabel(options: readonly HrViewFilterOption[], value: string): string {
  return options.find(option => option.value === value)?.label ?? value
}

/**
 * 判断展示状态标签是否命中筛选选项。
 * @param label - 行展示状态标签。
 * @param filter - 当前筛选条件。
 * @param options - 状态下拉选项。
 * @returns 是否命中状态筛选。
 */
export function matchesHrStatusLabel(label: string, filter: HrViewFilter,
  options: readonly HrViewFilterOption[]): boolean {
  if (filter.status === '') return true
  return label === statusFilterLabel(options, filter.status)
}
