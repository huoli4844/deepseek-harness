/**
 * 注册同源业务写操作代理。
 * 只转发白名单路径与方法，并核对实时目录声明权限与当前员工权限；不处理界面逻辑。
 */
import type { IncomingMessage } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { createSwaggerLookup } from '../plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import type { EmployeeAccessStore } from '../employee-access.ts'
import { field } from '../business-forms/model.ts'
import { upstreamError } from './register-data-query-route.ts'
import { resolveBusinessWrite } from './write-policy.ts'
import { invalidateProxyCache } from '../proxy-response-cache.ts'

/** 业务写代理的同源路由地址。 */
const BASE = '/yuanshu-workbench/business-write'
/** 写请求体上限，避免异常负载。 */
const MAX_BODY_BYTES = 64 * 1024

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 读取有上限的 JSON 请求体；超限或非对象返回 undefined。 */
async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterableIterator<string | Uint8Array>) {
    const bytes = Buffer.from(chunk)
    size += bytes.byteLength
    if (size > MAX_BODY_BYTES) return undefined
    chunks.push(bytes)
  }
  try {
    return JSON.parse(Buffer.concat(chunks, size).toString('utf8')) as unknown
  } catch {
    return undefined
  }
}

/** 判断后台响应是否业务成功。 */
function upstreamSucceeded(response: Response, json: unknown): boolean {
  if (!response.ok) return false
  if (field(json, 'success') === false) return false
  const code = field(json, 'code')
  return code === undefined || [0, 200, 201, '0', '200', '201'].includes(code as number | string)
}


/** 将实时 OpenAPI 的去参数路径与实际请求路径逐段比对，避免把模板路径误判为契约不一致。 */
function matchesDeclaredPath(template: string, path: string): boolean {
  const declared = template.split('/')
  const actual = path.split('/')
  if (declared.length !== actual.length) return false
  return declared.every((segment, index) => segment.startsWith('{') && segment.endsWith('}')
    ? actual[index] !== undefined && actual[index] !== ''
    : segment === actual[index])
}

/**
 * 将白名单业务写代理注册到当前插件生命周期。
 * @param scope - 已注入 webServer 的宿主上下文。
 * @param api - 元枢后台服务地址。
 * @param lookup - 登录后同步的 Swagger 操作目录，用于核对写接口声明权限。
 * @param access - 当前员工的角色与权限读取器。
 */
export function registerBusinessWriteRoute(scope: Context, api: string,
  lookup: Pick<ReturnType<typeof createSwaggerLookup>, 'operations'>, access?: Pick<EmployeeAccessStore, 'read'>): void {
  scope.effect(() => scope.webServer.register({ kind: 'prefix', path: BASE, auth: 'required', async handler(req, res) {
    const send = (status: number, payload?: object): void => {
      res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
      res.end(payload === undefined ? undefined : JSON.stringify(payload))
    }
    const authorization = req.headers.authorization
    if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) { send(401); return }
    if (req.method !== 'POST' || req.headers['sec-fetch-site'] !== 'same-origin') { send(403); return }
    const tenant = req.headers['x-active-tenant']
    if (typeof tenant !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(tenant)) { send(400, { error: '缺少有效租户标识' }); return }
    try {
      const body = await readJsonBody(req)
      if (!object(body)) { send(400, { error: '请求内容无效' }); return }
      const path = body.path, method = body.method, payload = body.body
      if (typeof path !== 'string' || typeof method !== 'string' || !object(payload)) { send(400, { error: '请求内容无效' }); return }
      const rule = resolveBusinessWrite(path, method)
      if (rule === undefined) { send(403, { error: '该操作未在允许的业务写入范围内' }); return }
      const operations = await lookup.operations()
      if (!operations) { send(503, { error: '实时接口目录暂不可用' }); return }
      const declared = operations.find(item => item.method === rule.method
        && item.permission === rule.permission && matchesDeclaredPath(item.path, path))
      if (declared === undefined || declared.permission !== rule.permission) {
        send(409, { error: '接口契约与允许的写入范围不一致，请稍后重试' }); return
      }
      if (!access) { send(403, { error: '写入权限无法核实' }); return }
      const employee = await access.read(authorization, tenant)
      if (!employee.permissions?.includes(rule.permission)) { send(403, { error: '当前账号没有该操作的权限' }); return }
      const response = await fetch(new URL(path, api), {
        method: rule.method, redirect: 'error', signal: AbortSignal.timeout(20_000),
        headers: { authorization, accept: 'application/json', 'X-Active-Tenant': tenant, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json: unknown = await response.json().catch(() => undefined)
      if (!upstreamSucceeded(response, json)) {
        send(response.ok ? 502 : response.status, { error: upstreamError(response.status, json) }); return
      }
      invalidateProxyCache()
      const data = field(json, 'data')
      send(200, { data: data === undefined ? json : data })
    } catch (error) {
      scope.logger.warn('yuanshu: business write failed', error instanceof Error ? error.name : 'unknown error')
      send(502, { error: '业务提交失败，请稍后重试' })
    }
  } }), 'yuanshu: authorized business data write')
}
