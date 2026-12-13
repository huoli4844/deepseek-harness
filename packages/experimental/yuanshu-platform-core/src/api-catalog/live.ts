/** 从当前 OpenAPI 提取 JSON 读取动作；不回退编译快照，不执行网络或业务写入。 */
import { field } from '../business-forms/model.ts'
import type { ApiCatalogEntry, ApiParam } from './model.ts'

/** 当前目录包含操作权限，缺少映射时由宿主明确拒绝而非推断已授权。 */
export interface LiveApiEntry extends ApiCatalogEntry {
  readonly operationId: string
  readonly permission?: string
}
function object(raw: unknown): raw is Record<string, unknown> {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw)
}
/** 只解析本地引用，拒绝远程引用及循环。 */
export function resolveOpenApi(doc: unknown, raw: unknown, seen: readonly string[] = []): unknown {
  const ref = field(raw, '$ref')
  if (typeof ref !== 'string') return raw
  if (!ref.startsWith('#/') || seen.includes(ref) || seen.length >= 16) return undefined
  let value = doc
  for (const segment of ref.slice(2).split('/')) value = field(value, segment.replace(/~1/gu, '/').replace(/~0/gu, '~'))
  return resolveOpenApi(doc, value, [...seen, ref])
}
/** 路径级参数和操作级参数按位置/名称合并；缺少 Schema 时不能执行。 */
export function operationParams(doc: unknown, item: unknown, operation: unknown): readonly ApiParam[] | undefined {
  const merged = new Map<string, ApiParam>()
  for (const collection of [field(item, 'parameters'), field(operation, 'parameters')]) {
    if (collection === undefined) continue
    if (!Array.isArray(collection)) return
    for (const raw of collection) {
      const param = resolveOpenApi(doc, raw), location = field(param, 'in'), name = field(param, 'name')
      if (location !== 'path' && location !== 'query') {
        if (field(param, 'required') === true && location !== 'header') return
        if (location === 'header' && field(param, 'required') === true
          && !['authorization', 'x-active-tenant'].includes(String(name).toLowerCase())) return
        continue
      }
      const schema = resolveOpenApi(doc, field(param, 'schema')), type = field(schema, 'type')
      if (typeof name !== 'string' || !/^[\w.-]{1,128}$/u.test(name)
        || typeof type !== 'string' || !['string', 'integer', 'number', 'boolean'].includes(type)) return
      merged.set(`${location}:${name}`, { name, in: location, type,
        required: location === 'path' || field(param, 'required') === true,
        description: typeof field(param, 'description') === 'string' ? String(field(param, 'description')).slice(0, 200) : '' })
    }
  }
  const params = [...merged.values()]
  // 旧参数载体按名称传值，同名 path/query 不能悄悄共用一个值。
  if (new Set(params.map(param => param.name)).size !== params.length) return
  return params
}
/** 所有 API 模块的 JSON GET 动态发现；文件、流、重定向保留专用传输。 */
export function parseLiveReads(doc: unknown): readonly LiveApiEntry[] {
  const paths = field(doc, 'paths')
  if (!object(paths)) return []
  return Object.entries(paths).flatMap(([path, item]) => {
    const operation = field(item, 'get'), id = field(operation, 'operationId')
    if (!path.startsWith('/api/v1/') || typeof id !== 'string') return []
    const responses = field(operation, 'responses')
    if (!object(responses) || !Object.entries(responses).some(([status, response]) =>
      /^2\d\d$/u.test(status) && field(field(resolveOpenApi(doc, response), 'content'), 'application/json') !== undefined)) return []
    const params = operationParams(doc, item, operation)
    if (!params || [...path.matchAll(/\{([^}]+)\}/gu)].some(match => !params.some(param => param.in === 'path' && param.name === match[1]))) return []
    const tags = field(operation, 'tags'), permission = field(operation, 'x-yuanshu-workbench-permission')
    return [{ path, operationId: id, summary: typeof field(operation, 'summary') === 'string' ? String(field(operation, 'summary')) : id,
      tag: Array.isArray(tags) && typeof tags[0] === 'string' ? tags[0] : '', params, fields: [],
      ...(typeof permission === 'string' && permission ? { permission } : {}) }]
  })
}
