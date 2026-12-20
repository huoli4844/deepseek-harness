/** 发现业务应用公开的新增契约。目录仅供查询，不能授予写入权限或注册路由。 */
import { enterpriseRead } from '../../business-forms/enterprise-read-policy.ts'
import { apiSearchTerms, searchApiCatalog } from '../../api-catalog/search.ts'
import { parseLiveReads, operationParams } from '../../api-catalog/live.ts'
import type { CatalogPersistence, CatalogSnapshot } from '../../capability-catalog/model.ts'
import { restCapabilityEntries } from '../../capability-catalog/projection.ts'
import { projectDeletePath } from './project-delete-preview.ts'
import { openApiCreateTitle } from './openapi-create-action.ts'
import { parseCreatePreviews, parseDynamicCreates, parseOperationForms } from './dynamic-catalog.ts'
import { field } from '../../business-forms/model.ts'
import { localized, type HostLanguage } from '../../host-locale.ts'

interface CreateOperation {
  readonly object: string
  readonly path: string
  readonly aliases: readonly string[]
  readonly fields: readonly string[]
}

const apps = /^\/api\/v1\/apps\/(?:shaoshi|deepseek-harness)\//u
const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'] as const
const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase()

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseOperations(doc: unknown) {
  const paths = field(doc, 'paths')
  if (!object(paths)) throw new Error('无效的 Swagger 路由目录')
  return Object.entries(paths).flatMap(([path, entry]) => methods.flatMap((method) => {
    const operation = field(entry, method)
    if (!object(operation)) return []
    const summary = field(operation, 'summary')
    const id = field(operation, 'operationId')
    const declared = field(operation, 'x-yuanshu-workbench-permission') ?? field(field(operation, 'x-yuanshu-workbench-create'), 'permission')
    const permission = typeof declared === 'string' && /^[\w.:-]{1,256}$/u.test(declared) ? declared : undefined
    const a2ui = field(operation, 'x-a2ui')
    const render = field(a2ui, 'render'), action = field(a2ui, 'action')
    return [{ permission, params: operationParams(doc, entry, operation), path, method: method.toUpperCase(), summary: typeof summary === 'string' ? summary.slice(0, 200) : '',
      render: enterpriseRead(path, method.toUpperCase()) && action !== 'read' ? 'table' : typeof render === 'string' ? render : undefined,
      action: enterpriseRead(path, method.toUpperCase()) ? 'read' : typeof action === 'string' ? action : undefined,
      operationId: typeof id === 'string' ? id.slice(0, 160) : '' }]
  }))
}

/** 提取业务应用中声明为创建的 POST，外部引用及非对象请求体不作为字段来源。 */
export function parseSwaggerCreates(doc: unknown): readonly CreateOperation[] {
  const paths = field(doc, 'paths')
  if (!object(paths)) throw new Error('无效的 Swagger 路由目录')
  const schemas = field(field(doc, 'components'), 'schemas')
  return Object.entries(paths).flatMap(([path, item]) => {
    if (!apps.test(path) || enterpriseRead(path, 'POST')) return []
    const post = field(item, 'post')
    const label = openApiCreateTitle(post)
    if (!label) return []
    const body = field(post, 'requestBody')
    const schema = field(field(field(body, 'content'), 'application/json'), 'schema')
    const ref = field(schema, '$ref')
    const local = typeof ref === 'string' ? /^#\/components\/schemas\/([\w.-]+)$/u.exec(ref)?.[1] : undefined
    const resolved = local ? field(schemas, local) : schema
    const properties = field(resolved, 'properties')
    const operationId = field(post, 'operationId')
    const resource = path.split('/').at(-1) ?? ''
    return [{
      object: label, path, aliases: [label, resource, ...(typeof operationId === 'string' ? [operationId] : [])].map(normalize),
      fields: object(properties) ? Object.keys(properties).slice(0, 100) : [],
    }]
  })
}

/**
 * 查找同名创建操作，避免将不同业务应用里的同名对象自动视为同一动作。
 * @param operations - 目录中的创建操作。
 * @param target - 业务对象名称或别名。
 * @param language - 当前 Host 语言。
 * @returns 查找状态与说明。
 */
export function findSwaggerCreate(operations: readonly CreateOperation[], target: string, language: HostLanguage = 'zh') {
  const query = normalize(target)
  const matches = operations.filter(operation => operation.aliases.includes(query))
  if (matches.length > 1) return { state: 'ambiguous', candidates: matches.slice(0, 10).map(item => ({
    object: item.object, path: item.path,
  })) }
  const [match] = matches
  if (!match) return { state: 'unknown' }
  return { state: 'documented', object: match.object, fields: match.fields,
    reason: localized(language,
      '云端已发布新增接口，但当前对话动态表单缺少可用字段、权限或成功回执契约，无法安全生成复核表单。此状态只说明对话动态表单未就绪，不代表工作台独立业务页面未接入。',
      'The cloud has published a create API, but the current conversational dynamic form lacks usable fields, permissions, or a success receipt contract, so a review form cannot be generated safely. This state only means the conversational dynamic form is not ready; it does not mean dedicated workbench business pages are not integrated.') }
}

/** 同一个宿主合并目录请求，成功后短期复用；失败不等同于查无接口。 */
export function createSwaggerLookup(api: string, signal: AbortSignal, previewEnabled = false, persistence?: CatalogPersistence) {
  interface Catalog {
    readonly document: unknown
    readonly dynamic: ReturnType<typeof parseDynamicCreates>
    readonly previews: ReturnType<typeof parseCreatePreviews>
    readonly creates: readonly CreateOperation[]
    readonly operations: ReturnType<typeof parseOperations>
    readonly forms: ReturnType<typeof parseOperationForms>
    readonly reads: ReturnType<typeof parseLiveReads>
  }
  let cache: { readonly until: number; readonly catalog: Catalog } | undefined
  let pending: Promise<Catalog> | undefined
  let retryAt = 0

  const source = `rest:${api.replace(/\/+$/u, '')}`
  const parse = (doc: unknown): Catalog => ({ document: doc, dynamic: parseDynamicCreates(doc),
    previews: previewEnabled ? parseCreatePreviews(doc) : [], creates: parseSwaggerCreates(doc),
    operations: parseOperations(doc), forms: parseOperationForms(doc), reads: parseLiveReads(doc) })
  let stored: CatalogSnapshot | undefined
  try { stored = persistence?.read(source) } catch { stored = undefined }
  if (stored && stored.checkedAt <= Date.now() && stored.checkedAt + 300_000 > Date.now()) {
    try { cache = { until: stored.checkedAt + 300_000, catalog: parse(stored.document) } } catch { stored = undefined }
  }
  async function load() {
    const headers: Record<string, string> = {}
    if (stored?.etag) headers['If-None-Match'] = stored.etag
    else if (stored?.modified) headers['If-Modified-Since'] = stored.modified
    const response = await fetch(`${api.replace(/\/+$/u, '')}/openapi.json`, {
      headers, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
    })
    if (!response.ok && !(response.status === 304 && stored)) throw new Error('无法读取 Swagger')
    const doc: unknown = response.status === 304 ? stored?.document : await response.json()
    const catalog = response.status === 304 && cache ? cache.catalog : parse(doc)
    const snapshot = { checkedAt: Date.now(), document: doc,
      etag: response.headers.get('etag') ?? (response.status === 304 ? stored?.etag ?? null : null),
      modified: response.headers.get('last-modified') ?? (response.status === 304 ? stored?.modified ?? null : null) }
    if (response.status === 304) persistence?.touch(source, snapshot.checkedAt)
    else persistence?.replace(source, snapshot, restCapabilityEntries(doc))
    stored = snapshot
    cache = { until: snapshot.checkedAt + 300_000, catalog }
    return catalog
  }

  async function read(refresh: boolean): Promise<Catalog | undefined> {
    if (!pending && !refresh && cache && cache.until > Date.now()) return cache.catalog
    if (!pending && Date.now() < retryAt) return undefined
    pending ??= load().catch((error: unknown) => {
      retryAt = Date.now() + 15_000
      throw error
    }).finally(() => { pending = undefined })
    try {
      return await pending
    } catch {
      return undefined
    }
  }

  return {
    /** 读取本运行时所用数据库连接状态，未启用持久化时保持未就绪。 */
    databaseHealth() { return persistence?.health() },
    /** 与动作目录共用同一份在线契约缓存，供只读接口定义详情展示。 */
    async document() { return (await read(false))?.document },
    /** 返回当前缓存的完整动作声明，供固定文件流程核对各请求的正式权限。 */
    async operations() {
      return (await read(false))?.operations
    },
    async reads() { return (await read(false))?.reads },
    /** 本地 SQL 先缩小候选范围，再复用原有中文相关性评分，不向模型加载全部详情。 */
    async searchReads(query: string, options: Parameters<typeof searchApiCatalog>[2]) {
      const catalog = await read(false)
      if (!catalog) return undefined
      const candidates = persistence ? new Set(persistence.entries(source, apiSearchTerms(query).join(' '), 'GET', true).map(item => item.path)) : undefined
      return searchApiCatalog(candidates ? catalog.reads.filter(item => candidates.has(item.path)) : catalog.reads, query, options)
    },
    async refresh() {
      return (await read(true))?.operations.length
    },
    async dynamicTargets(target: string) {
      const catalog = await read(false)
      return catalog?.dynamic.filter(action => action.aliases.some(alias => normalize(alias) === normalize(target)))
    },
    /** 批量导入预检只读取当前已发布的完整新增契约目录。 */
    async dynamicActions() { return (await read(false))?.dynamic },
    async dynamicOperation(operationId: string) {
      const catalog = await read(false)
      return catalog?.dynamic.find(action => action.operationId === operationId)
    },
    async previewTargets(target: string) {
      const catalog = await read(false)
      return catalog?.previews.filter(action => action.aliases.some(alias => normalize(alias) === normalize(target)))
    },
    async previewOperation(operationId: string) {
      return (await read(false))?.previews.find(action => action.operationId === operationId)
    },
    async operationFields(operationId: string) {
      return (await read(false))?.forms.get(operationId)
    },
    async operation(operationId: string) {
      return (await read(false))?.operations.find(item => item.operationId === operationId)
    },
    async listOperation(path: string) {
      return (await read(false))?.operations.find(item => item.path === path && item.method === 'GET')
    },
    async findCreate(target: string, language: HostLanguage = 'zh') {
      const catalog = await read(false)
      return catalog ? findSwaggerCreate(catalog.creates, target, language) : { state: 'catalog_unavailable' }
    },
    async search(query: string, offset = 0, limit = 12) {
      const catalog = await read(false)
      if (!catalog) return { state: 'catalog_unavailable' }
      const words = normalize(query).split(/\s+/u)
      const localKeys = persistence ? new Set(persistence.entries(source, query).map(item => item.key)) : undefined
      const matches = catalog.operations.filter((operation) => {
        const text = normalize(`${operation.method} ${operation.summary} ${operation.path} ${operation.operationId}`)
        const projectBatch = operation.path === projectDeletePath && operation.method === 'DELETE'
          && operation.render === 'confirm' && operation.action === 'delete'
        const searchable = projectBatch ? text + ' 批量删除项目 项目批量删除 项目批删 批删项目 batch delete projects' : text
        return projectBatch ? words.every(word => searchable.includes(word))
          : localKeys ? localKeys.has(`${operation.method} ${operation.path}`) : words.every(word => searchable.includes(word))
      })
      const start = Number.isSafeInteger(offset) ? Math.max(0, offset) : 0
      const size = Number.isSafeInteger(limit) ? Math.max(1, Math.min(20, limit)) : 12
      return { state: 'documented', operations: matches.slice(start, start + size).map(({ params: _params, ...summary }) => summary), total: matches.length, offset: start,
        next_offset: start + size < matches.length ? start + size : null }
    },
  }
}
