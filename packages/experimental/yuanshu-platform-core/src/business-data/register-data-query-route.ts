/**
 * 注册授权只读业务查询服务。
 * 只允许实时 Swagger 目录中的 GET，并验证当前员工、租户和读取权限；不处理写操作或界面逻辑。
 */
import { enterpriseRead } from '../business-forms/enterprise-read-policy.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { createSwaggerLookup } from '../plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import type { EmployeeAccessStore } from '../employee-access.ts'
import { field } from '../business-forms/model.ts'
import { buildApiUrl, ApiQueryError } from '../api-catalog/query.ts'
import { cachedProxyResponse, makeProxyCacheKey } from '../proxy-response-cache.ts'

/** 共享只读业务查询的同源路由地址。 */
const BASE = '/yuanshu-workbench/data-query'
/** 单次返回的最大记录数，与接口目录查询工具一致。 */
const MAX_LIMIT = 50
/** 响应体字符上限，防止超大对象拖垮工作台。 */
const MAX_RESPONSE_CHARS = 200_000
/** 只读列表短时缓存时长：减少页面切换和重复面板读取的上游请求。 */
const DATA_QUERY_CACHE_TTL_MS = 15_000

/**
 * 将集合结果裁剪为受控分页形状，详情对象及其子表保持完整。
 * @param data - 后台 data 字段。
 * @param limit - 本次允许返回的行数。
 * @returns 受控大小的数据。
 */
function shapeData(data: unknown, limit: number): unknown {
  if (typeof data === 'object' && data !== null && !Array.isArray(data) && 'id' in data && !('total' in data)) return data
  const rows = Array.isArray(data) ? data
    : typeof data === 'object' && data !== null && Array.isArray((data as { items?: unknown }).items)
      ? (data as { items: unknown[] }).items
      : Array.isArray(field(data, 'list')) ? field(data, 'list') as unknown[] : undefined
  if (rows === undefined) return data
  const total = Array.isArray(data) ? rows.length : (data as { total?: unknown }).total
  return { total: typeof total === 'number' ? total : undefined, items: rows.slice(0, limit) }
}

/**
 * 从后台响应提取安全的用户可读错误。
 * @param status - 后台 HTTP 状态码。
 * @param json - 后台响应体。
 * @returns 不含 HTML 或链接的错误说明。
 */
/**
 * 从后台响应提取安全的用户可读错误说明。
 * @param status - 后台 HTTP 状态码。
 * @param json - 后台响应体。
 * @returns 不含 HTML、链接或内部诊断的错误文本。
 */
export function upstreamError(status: number, json: unknown): string {
  // 仅保留后台给出的短文本错误，避免把 HTML 或内部诊断透传到页面。
  const detail = typeof json === 'object' && json !== null
    ? (json as { message?: unknown; error?: unknown }).message ?? (json as { error?: unknown }).error : undefined
  if (typeof detail === 'string' && detail.trim() !== '' && detail.length <= 200
    && !/[<>\p{Cc}]|https?:\/\//iu.test(detail)) return detail.trim()
  return status === 401 ? '登录状态已失效，请重新登录后重试'
    : status === 403 ? '当前账号没有该数据的查询权限'
      : status === 404 ? '没有找到对应的数据或接口'
        : `后台查询失败（HTTP ${status}）`
}

/**
 * 将授权只读代理注册到当前插件生命周期。
 * @param scope - 已注入 webServer 的宿主上下文。
 * @param api - 元枢后台服务地址。
 * @param lookup - 登录后同步的 Swagger 只读目录。
 * @param access - 当前员工的角色与权限读取器。
 */
export function registerDataQueryRoute(scope: Context, api: string,
  lookup: Pick<ReturnType<typeof createSwaggerLookup>, 'reads'>, access?: Pick<EmployeeAccessStore, 'read'>): void {
  scope.effect(() => scope.webServer.register({ kind: 'prefix', path: BASE, auth: 'required', async handler(req, res) {
    const send = (status: number, payload?: object): void => {
      res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
      res.end(payload === undefined ? undefined : JSON.stringify(payload))
    }
    const authorization = req.headers.authorization
    if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) { send(401); return }
    if (req.method !== 'GET' || req.headers['sec-fetch-site'] !== 'same-origin') { send(403); return }
    const incoming = new URL(req.url ?? '/', 'http://localhost')
    try {
      const target = incoming.searchParams.get('path')
      if (target === null || !target.startsWith('/api/v1/')) { send(400, { error: '缺少接口路径' }); return }
      const catalog = await lookup.reads()
      if (!catalog) { send(503, { error: '实时接口目录暂不可用' }); return }
      const entry = catalog.find(item => item.path === target)
      if (entry === undefined) { send(404, { error: '接口不在只读数据目录中' }); return }
      const tenant = req.headers['x-active-tenant']
      if (typeof tenant !== 'string' || !access || !enterpriseRead(entry.path) && !entry.permission) {
        send(403, { error: '读取权限无法核实' }); return
      }
      const employee = await access.read(authorization, tenant)
      if (!enterpriseRead(entry.path) && (!entry.permission || !employee.permissions?.includes(entry.permission))) {
        send(403, { error: '没有该数据的读取权限' }); return
      }
      const limit = Math.min(Math.max(Number(incoming.searchParams.get('limit') ?? '20') || 20, 1), MAX_LIMIT)
      const declared = new Set(entry.params.map(param => param.name))
      const params: Record<string, string> = {}
      for (const [name, value] of incoming.searchParams) {
        if (name === 'path' || name === 'limit') continue
        if (!declared.has(name)) { scope.logger.warn(`yuanshu: data query 忽略未声明参数 ${name}（${target}）`); continue }
        params[name] = value
      }
      const built = buildApiUrl(entry, params)
      const remote = new URL(built.path, api)
      for (const [name, value] of built.query) remote.searchParams.append(name, value)
      const cacheKey = makeProxyCacheKey('data-query', `${remote.href}|${limit}`, authorization, tenant)
      const cached = await cachedProxyResponse(cacheKey, DATA_QUERY_CACHE_TTL_MS, async () => {
        const response = await fetch(remote, { method: 'GET', headers: {
          authorization, accept: 'application/json', 'X-Active-Tenant': tenant,
        }, redirect: 'error', signal: AbortSignal.timeout(20_000) })
        const body = new Uint8Array(await response.arrayBuffer())
        return {
          status: response.status,
          headers: { 'content-type': response.headers.get('content-type') ?? 'application/json; charset=utf-8' },
          body,
        }
      })
      let json: unknown
      try {
        json = JSON.parse(new TextDecoder().decode(cached.body)) as unknown
      } catch {
        json = undefined
      }
      const ok = cached.status >= 200 && cached.status < 300
      const code = field(json, 'code')
      if (!ok || code !== undefined && code !== 0 && code !== 200 && code !== 201
        && code !== '0' && code !== '200' && code !== '201'
        || typeof json === 'object' && json !== null && (json as { success?: unknown }).success === false) {
        send(ok ? 502 : cached.status, { error: upstreamError(cached.status, json) }); return
      }
      const data = typeof json === 'object' && json !== null && 'data' in json ? (json as { data?: unknown }).data : json
      const labels = Object.fromEntries(entry.fields.map(item => [item.name, item.description]))
      const payload = JSON.stringify({ data: shapeData(data, limit), labels,
        pagination: { supported: declared.has('page') && declared.has('page_size') } })
      if (payload.length > MAX_RESPONSE_CHARS) { send(502, { error: '响应内容过大，请增加筛选条件' }); return }
      send(200, JSON.parse(payload) as object)
    } catch (error) {
      if (error instanceof ApiQueryError) { send(error.status, { error: error.message }); return }
      send(502, { error: '数据卡片查询失败' })
    }
  } }), 'yuanshu: authorized business data query')
}
