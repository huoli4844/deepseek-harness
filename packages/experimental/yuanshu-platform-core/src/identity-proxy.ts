/**
 * 身份、目录与标准岗位的同源代理（host 侧）。
 *
 * 浏览器通过同源路由访问元枢数据；本模块把已存在的后台端点映射为同源路由，
 * 只读查询透传 GET，标准岗位支持新增与更新；这里不含任何界面文案或展示逻辑。
 */

/** 代理所需的最小请求结构，避免把 host 框架类型泄漏进本模块。 */
interface ProxyRequest {
  readonly url?: string | undefined
  readonly method?: string | undefined
}

/** 代理所需的最小响应结构。 */
interface ProxyResponse {
  writeHead(status: number, headers: Record<string, string>): unknown
  end(body?: string | Uint8Array): unknown
}

/** 身份代理路由决策：read/write 携带后台地址，method 表示方法不匹配。 */
type IdentityProxyDecision =
  | { readonly type: 'read' | 'write'; readonly remote: URL }
  | { readonly type: 'method'; readonly allow: string }

/** 项目编码白名单：仅允许业务编码常用字符，防止路径注入。 */
const PROJECT_CODE = /^[A-Za-z0-9_-]{1,64}$/u

/** 标准岗位单项路径：只允许正整数标识。 */
const POSITION_ITEM = /^positions\/([1-9]\d*)$/u

/** 默认项目编码：后台工时接口要求路径参数，未显式指定时使用少仕示例项目。 */
const DEFAULT_PROJECT_CODE = 'EP220501'

/**
 * 把同源路径解析为后台地址并校验请求方法；未知路径返回 undefined。
 * @param url - 浏览器请求地址。
 * @param method - 浏览器请求方法。
 * @param authApi - 云端身份 API 根地址（不带末尾斜杠）。
 * @param dataApi - 本地业务数据 API 根地址（不带末尾斜杠）。
 * @returns 路由决策，或 undefined 表示路由不存在。
 */
function resolveIdentityRoute(url: URL, method: string, authApi: string, dataApi: string): IdentityProxyDecision | undefined {
  const prefix = '/yuanshu-workbench/identity/'
  if (!url.pathname.startsWith(prefix)) return undefined
  const endpoint = url.pathname.slice(prefix.length)
  const read = (remote: URL): IdentityProxyDecision =>
    method === 'GET' ? { type: 'read', remote } : { type: 'method', allow: 'GET' }
  if (endpoint === 'me') return read(new URL(`${authApi}/api/v1/user/me`))
  if (endpoint === 'profile') return read(new URL(`${authApi}/api/v1/apps/shaoshi/workbench/profile`))
  if (endpoint === 'position') return read(new URL(`${authApi}/api/v1/apps/shaoshi/workbench/position`))
  if (endpoint === 'job-grades') return read(new URL(`${authApi}/api/v1/job-grades/all`))
  if (endpoint === 'positions') {
    if (method === 'GET') return { type: 'read', remote: new URL(`${authApi}/api/v1/positions/all`) }
    if (method === 'POST') return { type: 'write', remote: new URL(`${authApi}/api/v1/positions`) }
    return { type: 'method', allow: 'GET, POST' }
  }
  const position = POSITION_ITEM.exec(endpoint)
  if (position !== null) {
    if (method !== 'PUT') return { type: 'method', allow: 'PUT' }
    return { type: 'write', remote: new URL(`${authApi}/api/v1/positions/${position[1] ?? ''}`) }
  }
  if (endpoint === 'labor-hours') {
    if (method !== 'GET') return { type: 'method', allow: 'GET' }
    const code = url.searchParams.get('code') ?? DEFAULT_PROJECT_CODE
    if (!PROJECT_CODE.test(code)) return undefined
    return { type: 'read', remote: new URL(`${dataApi}/api/v1/apps/shaoshi/projects/${encodeURIComponent(code)}/labor-hours`) }
  }
  return undefined
}

/**
 * 代理一个身份类请求；响应体与状态码原样透传，便于客户端按既有契约解析。
 * 写请求的请求体由调用方读取并传入，且仅在路由允许 POST/PUT 时转发。
 * @param req - 浏览器请求。
 * @param res - 浏览器响应。
 * @param authApi - 云端身份 API 根地址。
 * @param dataApi - 本地业务数据 API 根地址。
 * @param authorization - 浏览器携带的后台 Bearer 凭证。
 * @param activeTenant - 当前租户编码。
 * @param signal - 请求生命周期信号。
 * @param body - 写请求的 JSON 请求体；GET 请求不传。
 */
export async function proxyIdentityRequest(
  req: ProxyRequest,
  res: ProxyResponse,
  authApi: string,
  dataApi: string,
  authorization: string,
  activeTenant: string | undefined,
  signal: AbortSignal,
  body?: Uint8Array<ArrayBuffer>,
): Promise<void> {
  const send = (status: number): void => {
    res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' })
    res.end('{}')
  }
  const method = req.method ?? 'GET'
  const decision = resolveIdentityRoute(new URL(req.url ?? '/', 'http://localhost'), method, authApi, dataApi)
  if (decision === undefined) {
    send(404)
    return
  }
  if (decision.type === 'method') {
    res.writeHead(405, { allow: decision.allow, 'cache-control': 'no-store' })
    res.end()
    return
  }
  const headers: Record<string, string> = { authorization, accept: 'application/json' }
  if (activeTenant !== undefined && activeTenant !== '') headers['X-Active-Tenant'] = activeTenant
  let payload: Uint8Array<ArrayBuffer> | undefined
  if (decision.type === 'write') {
    if (body === undefined) {
      res.writeHead(400, { 'cache-control': 'no-store' })
      res.end()
      return
    }
    payload = body
    headers['content-type'] = 'application/json'
  }
  const response = await fetch(decision.remote, {
    method,
    headers,
    ...(payload === undefined ? {} : { body: payload }),
    signal,
    redirect: 'error',
  })
  const result = new Uint8Array(await response.arrayBuffer())
  res.writeHead(response.status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  })
  res.end(result)
}
