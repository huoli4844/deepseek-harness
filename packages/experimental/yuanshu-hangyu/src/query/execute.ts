/** 航宇只读执行器；路径由最新契约决定，参数在实际请求前校验。 */
import type { JsonObject, QueryCatalog, QueryEntry } from './model.ts'
import { localized, type HostLanguage } from '../locale.ts'
import { object, resolveSchema } from './catalog.ts'
import { readHangyuJson } from './transport.ts'

function validateValue(value: unknown, rawSchema: JsonObject, catalog: QueryCatalog, language: HostLanguage): string {
  const schema = resolveSchema(rawSchema, catalog.components, language)
  if (Array.isArray(schema.anyOf)) {
    const types = schema.anyOf.map(item => resolveSchema(item, catalog.components, language)).filter(item => item.type !== 'null')
    if (types.length !== 1) throw new Error(localized(language, '该查询参数的联合类型尚不支持', 'Union types for this query parameter are not supported yet'))
    return validateValue(value, types[0] ?? {}, catalog, language)
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    throw new Error(localized(language, '参数不在接口允许的枚举中', 'Parameter is not in the enum allowed by the API'))
  }
  if (schema.type === 'integer' || schema.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)
      || (schema.type === 'integer' && !Number.isSafeInteger(value))) {
      throw new Error(localized(language, '查询参数必须是有效数字', 'Query parameter must be a valid number'))
    }
    if ((typeof schema.minimum === 'number' && value < schema.minimum)
      || (typeof schema.maximum === 'number' && value > schema.maximum)) {
      throw new Error(localized(language, '查询参数超出接口范围', 'Query parameter is outside the API range'))
    }
  } else if (schema.type === 'boolean') {
    if (typeof value !== 'boolean') throw new Error(localized(language, '查询参数必须为布尔值', 'Query parameter must be a boolean'))
  } else if (schema.type === 'string') {
    const maxLength = Math.min(typeof schema.maxLength === 'number' ? schema.maxLength : 1000, 6000)
    if (typeof value !== 'string' || value.length > maxLength || /\p{Cc}/u.test(value)) {
      throw new Error(localized(language, '查询参数必须为有效文本', 'Query parameter must be valid text'))
    }
    if ((typeof schema.maxLength === 'number' && value.length > schema.maxLength)
      || (typeof schema.minLength === 'number' && value.length < schema.minLength)) {
      throw new Error(localized(language, '查询文本长度超出接口范围', 'Query text length is outside the API range'))
    }
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern, 'u').test(value)) {
      throw new Error(localized(language, '查询参数格式不符合接口定义', 'Query parameter format does not match the API definition'))
    }
  } else {
    throw new Error(localized(language, '该查询参数类型尚不支持，请技术人员完善接口契约',
      'This query parameter type is not supported yet; ask an engineer to complete the API contract'))
  }
  return String(value)
}

/**
 * 构建 GET 请求；拒绝未声明参数、路径穿越与模型指定的地址。
 * @param entry - 已登记的查询接口。
 * @param params - 模型传入的参数对象。
 * @param catalog - 当前接口目录与组件定义。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 仅指向本机服务的接口路径与查询串。
 */
export function queryPath(entry: QueryEntry, params: unknown, catalog: QueryCatalog, language: HostLanguage = 'zh'): string {
  const values = params === undefined ? {} : object(params)
  if (params !== undefined && (typeof params !== 'object' || params === null || Array.isArray(params))) {
    throw new Error(localized(language, 'params 必须为参数对象', 'params must be a parameter object'))
  }
  if (Object.keys(values).some(key => !entry.parameters.some(param => param.name === key))) {
    throw new Error(localized(language, '查询包含未声明参数，请先查看接口定义',
      'Query contains undeclared parameters; check the API definition first'))
  }
  let path = entry.path
  const query = new URLSearchParams()
  for (const param of entry.parameters) {
    const value = values[param.name]
    if (value === undefined) {
      if (param.required) throw new Error(localized(language, `缺少必填参数 ${param.name}`, `Missing required parameter ${param.name}`))
      continue
    }
    const text = validateValue(value, param.schema, catalog, language)
    if (param.location === 'path') {
      if (text === '.' || text === '..' || /[/\\?#%]/u.test(text)) throw new Error(localized(language, '路径参数无效', 'Invalid path parameter'))
      path = path.replace(`{${param.name}}`, encodeURIComponent(text))
    } else query.set(param.name, text)
  }
  if (/[{}]/u.test(path)) throw new Error(localized(language, '接口路径参数未完整提供', 'API path parameters are not fully provided'))
  return query.size ? `${path}?${query}` : path
}

/**
 * 完整工具结果按 UTF-8 字节限长，裁剪位置显式返回，避免误当全量数据。
 * @param value - 待返回的完整结果。
 * @param limit - 每个数组最多保留的条数。
 * @param metadata - 附加在结果顶层的来源与口径字段。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 不超过 48,000 UTF-8 字节的 JSON 文本。
 */
export function boundedResult(value: unknown, limit = 20, metadata: JsonObject = {}, language: HostLanguage = 'zh'): string {
  const truncated: string[] = []
  const source = object(value)
  if (typeof source.total === 'number' && Array.isArray(source.items) && source.total > source.items.length) {
    truncated.push(localized(language, `服务端分页：共${source.total}条，本页${source.items.length}条`,
      `Server-side pagination: ${source.total} total, ${source.items.length} on this page`))
  }
  const trim = (item: unknown, path: string): unknown => {
    if (Array.isArray(item)) {
      if (item.length > limit) truncated.push(`${path}: ${item.length}→${limit}`)
      return item.slice(0, limit).map((child, index) => trim(child, `${path}[${index}]`))
    }
    if (typeof item === 'object' && item !== null) {
      return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, trim(child, `${path}.${key}`)]))
    }
    return item
  }
  const data = trim(value, '$')
  const result = JSON.stringify({ ...metadata, data, truncated, complete: truncated.length === 0 })
  if (Buffer.byteLength(result, 'utf8') <= 48000) return result
  const fallback = JSON.stringify({ ...metadata, data: null, complete: false,
    reason: localized(language,
      '查询结果超过展示上限；请用明细接口按关键词和页码缩小范围，不得基于缺失记录推断全量结论。',
      'Query result exceeds the display limit; narrow the scope with the detail API by keyword and page, and do not infer full conclusions from missing records.') })
  return Buffer.byteLength(fallback, 'utf8') <= 48000 ? fallback
    : JSON.stringify({ data: null, complete: false,
      reason: localized(language, '接口元数据超过展示上限，请技术人员检查接口契约。',
        'API metadata exceeds the display limit; ask an engineer to check the API contract.') })
}

/**
 * 实时查询只接受本次目录中登记的 GET，返回带时间、口径和裁剪说明的结果。
 * @param catalog - 当前接口目录。
 * @param path - 目标接口路径。
 * @param params - 查询参数对象。
 * @param limit - 每个数组最多保留的条数。
 * @param signal - 本次查询的取消信号。
 * @param request - 可注入的 fetch 实现，默认全局 fetch。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 带元数据和裁剪信息的 JSON 文本。
 */
export async function executeQuery(catalog: QueryCatalog, path: string, params: unknown,
  limit: number, signal: AbortSignal, request?: typeof fetch, language: HostLanguage = 'zh'): Promise<string> {
  const entry = catalog.entries.find(item => item.path === path)
  if (!entry || entry.operation['x-hangyu-query'] !== true) {
    throw new Error(localized(language, '接口未登记为航宇只读查询，请先检索接口',
      'API is not registered as a Hangyu read-only query; search for the API first'))
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    throw new Error(localized(language, '返回条数必须在1至50之间', 'Return count must be between 1 and 50'))
  }
  const url = queryPath(entry, params, catalog, language)
  const payload = await readHangyuJson(url, signal, request, language)
  const source = object(payload)
  const unknownBasis = source.data_kind === 'reference_copy' || source.data_kind === 'database_records'
  if (typeof source.data_kind !== 'string' || !['simulation', 'reference_copy', 'database_records'].includes(source.data_kind) || typeof source.dataset_code !== 'string'
    || (typeof source.dataset_version !== 'number' && !(unknownBasis && source.dataset_version === null))
    || (typeof source.as_of_at !== 'string' && !(unknownBasis && source.as_of_at === null))) {
    throw new Error(localized(language, '航宇接口缺少数据集、版本或模拟标识，请后台服务开发人员检查返回契约',
      'Hangyu API response lacks dataset, version, or simulation metadata; ask the backend service developer to check the response contract'))
  }
  const guidance = localized(language,
    'simulation是航宇模拟场景；reference_copy是复制参考记录；database_records是当前库记录，需核对source_datasets与字段来源，不能自动认定航宇实绩。禁止将不同来源、单位或币种混合统计。as_of_at为空表示源时间未知，queried_at仅查询时间。成本14单与制造25单不可合并；建议附编号和依据，缺记录时说明。',
    'simulation marks Hangyu simulated scenarios; reference_copy marks copied reference records; database_records marks current database records, whose source_datasets and field sources must be verified and must not be treated automatically as actual Hangyu performance. Do not combine statistics from different sources, units, or currencies. An empty as_of_at means the source time is unknown; queried_at is only the query time. The 14 cost orders and 25 manufacturing orders cannot be merged; cite ids and evidence, and state when records are missing.')
  return boundedResult(payload, limit, { path, queried_at: new Date().toISOString(),
    dataset_code: source.dataset_code, dataset_version: source.dataset_version,
    data_kind: source.data_kind, as_of_at: source.as_of_at,
    source_scope: source.source_scope, guidance }, language)
}
