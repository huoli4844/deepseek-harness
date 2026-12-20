/** 结构化查询契约校验：只允许正式字段和操作符，不生成 SQL、不依赖网络或界面。 */
import { z } from 'zod'
import { field } from '../../business-forms/model.ts'
import { localized, type HostLanguage } from '../../host-locale.ts'

const identifier = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/u).max(63)
const scalar = z.union([z.string().max(8000),
  z.number().finite().refine(value => !Number.isInteger(value) || Number.isSafeInteger(value)), z.boolean()])

function querySchema(language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  const filter = z.object({ column: identifier,
    op: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'not_in', 'is_null', 'not_null']),
    value: z.union([scalar, z.array(scalar).min(1).max(1000), z.null()]).optional(),
  }).strict().superRefine((value, ctx) => {
    const empty = value.op === 'is_null' || value.op === 'not_null'
    const list = value.op === 'in' || value.op === 'not_in'
    if (empty ? value.value !== undefined && value.value !== null
      : value.value === undefined || value.value === null || list !== Array.isArray(value.value)) {
      ctx.addIssue({ code: 'custom', message: t('条件值与操作符不匹配', 'Condition value does not match the operator') })
    }
    if (['like', 'ilike'].includes(value.op) && typeof value.value !== 'string') {
      ctx.addIssue({ code: 'custom', message: t('模式匹配需要文本', 'Pattern matching requires text') })
    }
  })
  return z.object({ table: identifier, columns: z.array(identifier).max(256).optional(),
    filters: z.array(filter).max(64).optional(),
    order_by: z.array(z.object({ column: identifier, direction: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional() }).strict()).max(16).optional(),
    group_by: z.array(identifier).max(16).optional(),
    aggregates: z.array(z.object({ function: z.enum(['count', 'sum', 'avg', 'min', 'max']),
      column: z.union([identifier, z.literal('*')]), alias: identifier }).strict()).max(16).optional(),
    limit: z.number().int().min(1).max(1000).default(200), offset: z.number().int().min(0).max(9007199254740000).default(0),
  }).strict()
}

/** 验证请求结构与当前表列，聚合输出别名只允许用于输出排序。 */
export function validateEnterpriseQuery(input: unknown, metadata: unknown, language: HostLanguage = 'zh') {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  const query = querySchema(language).parse(input)
  const columns = field(field(metadata, 'schema'), 'columns')
  if (!Array.isArray(columns)) throw new Error(t('实时表结构缺失，不能猜测字段', 'Live table schema is missing; do not guess fields'))
  const known = new Set(columns.map(item => field(item, 'name')))
  const names = [...query.columns ?? [], ...query.group_by ?? []]
  const aliases = (query.aggregates ?? []).map(item => item.alias)
  if (new Set(query.columns).size !== query.columns?.length && query.columns !== undefined) {
    throw new Error(t('返回字段重复', 'Duplicate returned columns'))
  }
  if (new Set(query.group_by).size !== query.group_by?.length && query.group_by !== undefined) {
    throw new Error(t('分组字段重复', 'Duplicate group_by columns'))
  }
  if (new Set(aliases).size !== aliases.length || aliases.some(alias => query.group_by?.includes(alias))) {
    throw new Error(t('聚合名称重复', 'Duplicate aggregate aliases'))
  }
  if ((query.group_by?.length || query.aggregates?.length) && query.columns?.length) {
    throw new Error(t('聚合查询不能同时指定明细字段', 'Aggregate queries cannot also specify detail columns'))
  }
  for (const item of query.filters ?? []) names.push(item.column)
  for (const item of query.aggregates ?? []) {
    if (item.column === '*' && item.function !== 'count') throw new Error(t('只有计数允许使用星号', 'Only count allows the star column'))
    if (item.column !== '*') names.push(item.column)
  }
  const output = new Set([...query.group_by ?? [], ...aliases])
  for (const item of query.order_by ?? []) {
    if (query.group_by?.length || query.aggregates?.length) {
      if (!output.has(item.column)) throw new Error(t('聚合排序字段不在输出中', 'Aggregate order_by column is not in the output'))
    } else names.push(item.column)
  }
  if (names.some(name => !known.has(name))) throw new Error(t('查询字段不在当前实时结构中', 'Query column is not in the current live schema'))
  return query
}
