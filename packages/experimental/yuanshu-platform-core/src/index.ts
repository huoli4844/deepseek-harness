/** Host registration for the Shaoshi workbench and its optional YuanShu connection. */
import { registerUserConfigRoutes } from './user-config/routes.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { McpAccountCopy } from '@deepseek-ai/dsh-mcp-account'
import type {} from '@deepseek-ai/dsh-mcp-manager'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-tools'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { cacheOemIcon, cacheOemSystemName, readCachedOemIcon, readCachedOemSystemName } from './oem-brand-cache.ts'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import { fileURLToPath } from 'node:url'
import { registerBusinessSkill } from './plugins/yuanshu-equipment-intake/capability-skill.ts'
import { applyDailyReport } from './daily-report-runtime.ts'
import { loadYuanshuConfig } from '@deepseek-ai/dsh-yuanshu-config'
import { registerAssistantSessions } from './assistant-session-routes.ts'
import { loadEmployee, YuanShuIdentityUnavailable, YuanShuSessionExpired } from './employee.ts'
import { EmployeeAccessStore } from './employee-access.ts'
import { registerEmployeeAccess } from './employee-access-route.ts'
import { HolidayCalendarStore } from './holiday-calendar.ts'
import { loadRolePermissionCatalog } from './permission-catalog.ts'
import { loadProjectCards, loadProjectTotal, summarizeProjectMetrics } from './project-cards.ts'
import { loadAllBriefingMetrics } from './header-metrics.ts'
import { loadCeoFinance } from './ceo-finance.ts'
import { loadOperatingHistory } from './operating-history.ts'
import { loadOperatingOverview } from './operating-overview.ts'
import type { createSwaggerLookup } from './plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { registerIntegrationStatus } from './integration-status.ts'
import { registerIntegrationCatalog } from './integration-catalog.ts'
import { proxyIdentityRequest } from './identity-proxy.ts'
import { proxyContractList } from './contract-proxy.ts'
import { organizationProxyRoute, ORGANIZATION_ROUTES as ORGANIZATION_PROXY_ROUTES } from './organization-proxy.ts'
import { shaoshiMasterMethodAllowed } from './master-data-proxy.ts'
import { projectProxyRoute } from './project-proxy.ts'
import { cachedProxyResponse, invalidateProxyCache, makeProxyCacheKey, peekProxyCache, storeProxyCache } from './proxy-response-cache.ts'
import { PlatformHomeLoader, YuanShuGrantMismatch } from './platform-home.ts'
import { registerMcpCapabilities } from './mcp-capabilities.ts'
import { registerTodoRoutes } from './todos/routes.ts'
import { createTodoIdentity } from './todos/identity.ts'
import { TodoStore } from './todos/store.ts'
import { registerTodoTools } from './todos/tools.ts'
import { registerPersonalPageRoutes } from './personal-pages/routes.ts'
import { PersonalPageStore } from './personal-pages/store.ts'
import { registerPersonalPageSkills } from './personal-pages/skills.ts'
import { registerSkillStoreRoutes } from './skill-store/routes.ts'
import { registerAgentStoreRoutes } from './agent-store/routes.ts'
import { registerConsoleSsoRoutes } from './console-sso/routes.ts'
import { registerConversationSyncRoutes } from './conversation-sync/routes.ts'
import { registerDsBotBridgeRoutes } from './ds-bot-bridge/routes.ts'
import { installLocalLogFile, type LocalLogFileConfig } from './local-log-file.ts'
import { registerClientLogRoute, registerLogFileRoutes, registerLogInfoRoute } from './client-log-route.ts'
import z from '@deepseek-ai/schemastery'

/** Stable plugin name shown by the Loader. */
export const name = 'yuanshu-platform-core'

/** Optional employee MCP connection for a single-account DSH Host. */
export interface Config {
  /** Employee MCP authorization and request settings, or false to disable the connection. */
  mcp?: false | {
    /** MCP endpoint override; omitted values come from config/yuanshu.json. */
    url?: string
    /** Registered OAuth client ID override; omitted values come from config/yuanshu.json. */
    clientId?: string
    /** YuanShu API base URL override; omitted values come from config/yuanshu.json. */
    apiUrl?: string
    /** Deadline for MCP connection startup and initial tool discovery, in milliseconds. */
    startupTimeoutMs?: number
    /** Deadline for workbench API and MCP tool requests, in milliseconds. */
    requestTimeoutMs?: number
  }
  /** YuanShu business-data API configuration. */
  data?: {
    /** Business API base URL override; omitted values come from config/yuanshu.json. */
    apiUrl?: string
  }
  /** Host log file export for every plugin's ctx.logger output, or false to disable it. */
  logging?: LocalLogFileConfig
}

/** Validation and defaults for the optional employee connection. */
export const Config: z<Config> = z.object({
  mcp: z.union([z.const(false), z.object({
    url: z.string(),
    clientId: z.string(),
    apiUrl: z.string(),
    startupTimeoutMs: z.number().min(1000).max(300_000),
    requestTimeoutMs: z.number().min(1000).max(300_000),
  })]).default(false),
  data: z.object({
    apiUrl: z.string(),
  }).default({}),
  logging: z.union([z.const(false), z.object({
    dir: z.string(),
    fileName: z.string(),
    maxDays: z.number().min(0).max(3650),
    levels: z.dict(z.number().min(0).max(3)),
  })]).default({}),
})

const account = { en: 'YuanShu account', zh: '元枢账号' }
const connect = { en: 'Sign in to YuanShu', zh: '登录元枢' }
/** 工作台会话使用的默认 Agent preset；其他 preset 会话隐藏元枢 MCP 工具。 */
const WORKBENCH_AGENT_PRESET = 'standard'
/** 元枢 MCP 工具的全局命名空间前缀。 */
const YUANSHU_TOOL_PREFIX = `mcp__${name}__`
const copy: McpAccountCopy = {
  title: account,
  connect,
  activation: {
    title: connect,
    body: { en: 'Use your employee account to connect the workbench assistant.', zh: '使用员工账号连接工作台助理。' },
  },
  detail: {
    disconnected: { en: 'YuanShu is disconnected.', zh: '元枢未连接。' },
    waitingBrowser: { en: 'Finish signing in in your browser.', zh: '请在浏览器中完成登录。' },
    authorizing: { en: 'Authorizing YuanShu…', zh: '正在授权元枢…' },
    connecting: { en: 'Connecting to YuanShu…', zh: '正在连接元枢…' },
    connected: { en: 'YuanShu is connected.', zh: '元枢已连接。' },
    rejected: { en: 'Sign in to YuanShu again.', zh: '请重新登录元枢。' },
    scope: { en: 'The YuanShu grant lacks the required permission.', zh: '当前元枢授权缺少所需权限。' },
  },
  signOut: {
    title: { en: 'Sign out of YuanShu?', zh: '退出元枢账号？' },
    body: { en: 'Disconnect YuanShu from this DSH Host.', zh: '断开当前 DSH Host 与元枢的连接。' },
  },
  notice: {
    connected: { en: 'YuanShu connected.', zh: '元枢已连接。' },
    signedOut: { en: 'Signed out of YuanShu.', zh: '已退出元枢账号。' },
  },
}

function field(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) return undefined
  return (value as Record<string, unknown>)[key]
}

/** 工作台首页投影缓存时长：短期内重复进入面板直接使用缓存，写操作后失效。 */
const HOME_CACHE_TTL_MS = 15_000
const PERSONAL_ROUTE = /^\/yuanshu-workbench\/personal\/(calendars|calendar-events|tasks)(?:\/([1-9]\d*))?$/u
/** 主数据代理放行的资源集合，只保留云端仍在服务的少仕主数据。 */
const MASTER_RESOURCES = 'customers|suppliers|supplier-categories|materials|material-categories|equipments|onboarding-tasks|user-positions'
const SHAOSHI_MASTER_ROUTE = new RegExp(`^/yuanshu-workbench/(${MASTER_RESOURCES})(?:/([1-9]\\d*))?$`, 'u')

/** 设备台账与人员入职登记注册在独立应用命名空间下，用户任职沿用线上顶层路径，其余主数据沿用少仕应用。 */
function masterUpstreamPath(resource: string, id: string | undefined): string {
  if (resource === 'user-positions') return `/api/v1/user-positions${id === undefined ? '' : `/${id}`}`
  if (resource === 'equipments') return `/api/v1/apps/shaoshi/mes/equipments${id === undefined ? '' : `/${id}`}`
  if (resource === 'onboarding-tasks') return '/api/v1/apps/shaoshi/hr/onboarding-tasks'
  return `/api/v1/apps/shaoshi/${resource}${id === undefined ? '' : `/${id}`}`
}

async function requestBody(req: IncomingMessage): Promise<Buffer<ArrayBuffer> | undefined> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterableIterator<string | Uint8Array>) {
    const bytes = Buffer.from(chunk)
    size += bytes.byteLength
    if (size > 1_048_576) return undefined
    chunks.push(bytes)
  }
  return Buffer.concat(chunks, size)
}

function personalMethodAllowed(method: string, hasId: boolean): boolean {
  return hasId ? method === 'PUT' || method === 'DELETE' : method === 'GET' || method === 'POST'
}

async function proxyPersonalRequest(
  req: IncomingMessage,
  res: ServerResponse,
  api: string,
  authorization: string,
  activeTenant: string | undefined,
  signal: AbortSignal,
): Promise<void> {
  const incoming = new URL(req.url ?? '/', 'http://localhost')
  const route = PERSONAL_ROUTE.exec(incoming.pathname)
  const method = req.method ?? ''
  if (route === null || !personalMethodAllowed(method, route[2] !== undefined)) {
    res.writeHead(route === null ? 404 : 405, { 'cache-control': 'no-store' })
    res.end()
    return
  }
  const remote = new URL(`${api}/api/v1${incoming.pathname.slice('/yuanshu-workbench'.length)}`)
  remote.search = incoming.search
  const headers: Record<string, string> = { authorization, accept: 'application/json' }
  if (activeTenant !== undefined && activeTenant !== '') headers['X-Active-Tenant'] = activeTenant
  let body: Buffer<ArrayBuffer> | null = null
  if (method === 'POST' || method === 'PUT') {
    const payload = await requestBody(req)
    if (payload === undefined) {
      res.writeHead(413, { 'cache-control': 'no-store', connection: 'close' })
      res.end()
      return
    }
    body = payload
    headers['content-type'] = 'application/json'
  }
  const response = await fetch(remote, {
    method,
    headers,
    body,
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

async function proxyShaoshiMasterRequest(
  req: IncomingMessage,
  res: ServerResponse,
  api: string,
  authorization: string,
  activeTenant: string | undefined,
  signal: AbortSignal,
): Promise<void> {
  const incoming = new URL(req.url ?? '/', 'http://localhost')
  const route = SHAOSHI_MASTER_ROUTE.exec(incoming.pathname)
  const method = req.method ?? ''
  if (incoming.pathname === '/yuanshu-workbench/contracts') {
    const headers: Record<string, string> = { authorization, accept: 'application/json' }
    if (activeTenant) headers['X-Active-Tenant'] = activeTenant
    await proxyContractList(req, res, api, headers, signal)
    return
  }
  const project = projectProxyRoute(incoming.pathname)
  const upstreamPath = project?.path ?? (route === null ? undefined : masterUpstreamPath(route[1] ?? '', route[2]))
  const allowed = project?.methods.includes(method)
    ?? (route !== null && shaoshiMasterMethodAllowed(route[1] ?? '', method, route[2] !== undefined))
  if (upstreamPath === undefined || !allowed) {
    res.writeHead(upstreamPath === undefined ? 404 : 405, { 'cache-control': 'no-store' })
    res.end()
    return
  }
  const remote = new URL(`${api}${upstreamPath}`)
  remote.search = incoming.search
  const headers: Record<string, string> = { authorization, accept: 'application/json' }
  if (activeTenant !== undefined && activeTenant !== '') headers['X-Active-Tenant'] = activeTenant
  let body: Buffer<ArrayBuffer> | null = null
  if (method === 'POST' || method === 'PUT') {
    const payload = await requestBody(req)
    if (payload === undefined) {
      res.writeHead(413, { 'cache-control': 'no-store', connection: 'close' })
      res.end()
      return
    }
    body = payload
    headers['content-type'] = 'application/json'
  }
  if (method === 'GET') {
    const cacheKey = makeProxyCacheKey('master', remote.href, authorization, activeTenant)
    const cached = await cachedProxyResponse(cacheKey, 20_000, async () => {
      const response = await fetch(remote, { method, headers, signal, redirect: 'error' })
      return {
        status: response.status,
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: new Uint8Array(await response.arrayBuffer()),
      }
    })
    res.writeHead(cached.status, {
      'cache-control': 'no-store',
      'content-type': cached.headers['content-type'] ?? 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
    })
    res.end(cached.body)
    return
  }
  const response = await fetch(remote, { method, headers, body, signal, redirect: 'error' })
  const result = new Uint8Array(await response.arrayBuffer())
  if (response.ok) invalidateProxyCache()
  res.writeHead(response.status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  })
  res.end(result)
}

/** 成员写请求体上限，与后台一致：防止异常超大负载。 */
const ORGANIZATION_WRITE_BODY_LIMIT = 64 * 1024

/** 标准岗位写请求体上限：仅承载岗位名称、编码、序号与职责说明。 */
const IDENTITY_WRITE_BODY_LIMIT = 64 * 1024

/**
 * 转发组织架构树、成员列表查询与成员编辑、删除请求到本地后台。
 * 路由决策由 organizationProxyRoute 给出；写请求要求同源 sec-fetch-site。
 */
async function proxyOrganizationRequest(
  req: IncomingMessage,
  res: ServerResponse,
  api: string,
  authorization: string,
  activeTenant: string | undefined,
  signal: AbortSignal,
): Promise<void> {
  const incoming = new URL(req.url ?? '/', 'http://localhost')
  const forwardHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { authorization, accept: 'application/json' }
    if (activeTenant !== undefined && activeTenant !== '') headers['X-Active-Tenant'] = activeTenant
    return headers
  }
  const respond = async (response: Response): Promise<void> => {
    const result = new Uint8Array(await response.arrayBuffer())
    res.writeHead(response.status, {
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
    })
    res.end(result)
  }
  const decision = organizationProxyRoute(incoming.pathname, req.method ?? 'GET')
  if (decision === undefined) {
    res.writeHead(404, { 'cache-control': 'no-store' })
    res.end()
    return
  }
  if (decision.type === 'method') {
    res.writeHead(405, { allow: decision.allow, 'cache-control': 'no-store' })
    res.end()
    return
  }
  if (decision.type === 'write' && req.headers['sec-fetch-site'] !== 'same-origin') {
    res.writeHead(403, { 'cache-control': 'no-store' })
    res.end()
    return
  }
  const remote = new URL(`${api}${decision.remote}`)
  remote.search = incoming.search
  const headers = forwardHeaders()
  const method = req.method ?? 'GET'
  if (decision.type === 'write') {
    let body: Buffer<ArrayBuffer> | undefined
    if (method === 'PUT' || method === 'POST') {
      const payload = await requestBody(req)
      if (payload === undefined || payload.byteLength > ORGANIZATION_WRITE_BODY_LIMIT) {
        res.writeHead(400, { 'cache-control': 'no-store' })
        res.end()
        return
      }
      body = payload
      headers['content-type'] = 'application/json'
    }
    const response = await fetch(remote, { method, headers, ...(body === undefined ? {} : { body }), signal, redirect: 'error' })
    if (response.ok) invalidateProxyCache()
    await respond(response)
    return
  }
  const cacheKey = makeProxyCacheKey('organization', remote.href, authorization, activeTenant)
  const cached = await cachedProxyResponse(cacheKey, 20_000, async () => {
    const response = await fetch(remote, { method, headers, signal, redirect: 'error' })
    return {
      status: response.status,
      headers: { 'content-type': response.headers.get('content-type') ?? 'application/json; charset=utf-8' },
      body: new Uint8Array(await response.arrayBuffer()),
    }
  })
  res.writeHead(cached.status, {
    'cache-control': 'no-store',
    'content-type': cached.headers['content-type'] ?? 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  })
  res.end(cached.body)
}

/** 注册组织架构转发路由：统一鉴权、超时、能力检查与错误回包。 */
function registerOrganizationRoute(scope: Context, dataApi: string, timeoutMs: number,
  path: string, kind: 'exact' | 'prefix', unavailable: string,
  checkCapabilities: ((req: IncomingMessage, res: ServerResponse) => void) | undefined): void {
  scope.effect(() => scope.webServer.register({
    kind,
    path,
    auth: 'required',
    async handler(req, res) {
      const authorization = req.headers.authorization
      if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
        res.writeHead(401, { 'cache-control': 'no-store' })
        res.end()
        return
      }
      const lifetime = new AbortController()
      const close = () => { lifetime.abort() }
      res.once('close', close)
      try {
        await proxyOrganizationRequest(
          req,
          res,
          dataApi,
          authorization,
          typeof req.headers['x-active-tenant'] === 'string' ? req.headers['x-active-tenant'] : undefined,
          AbortSignal.any([lifetime.signal, AbortSignal.timeout(timeoutMs)]),
        )
      } catch (error) {
        if (!lifetime.signal.aborted && !res.headersSent) {
          scope.logger.warn(unavailable, error instanceof Error ? error.name : 'unknown error')
          res.writeHead(502, { 'cache-control': 'no-store', 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: unavailable }))
        }
      } finally {
        checkCapabilities?.(req, res)
        res.off('close', close)
      }
    },
  }), `yuanshu: organization ${path}`)
}

/**
 * 对非工作台会话屏蔽元枢 MCP 工具。
 *
 * 全局 MCP 注册只为登录与 OAuth 账号面板服务：其他对话不应看到或加载这些工具；
 * 工作台会话使用默认 standard preset，保持工具可用。
 * @param ctx - Workbench plugin context.
 */
function isolateYuanShuTools(ctx: Context): void {
  ctx.inject(['tools', 'agents', 'agentPresets'], (scope) => {
    const masks = new Map<Agent, () => void>()
    const refresh = (): void => {
      for (const [agent, dispose] of masks) {
        if (scope.agentPresets.composedPreset(agent.ctx) === WORKBENCH_AGENT_PRESET) {
          dispose()
          masks.delete(agent)
        }
      }
      for (const agent of scope.agents.list()) {
        if (masks.has(agent) || scope.agentPresets.composedPreset(agent.ctx) === WORKBENCH_AGENT_PRESET) continue
        const key = scopeOf(agent.ctx)
        if (key === undefined) continue
        const deny = scope.tools.getAll(key)
          .map(tool => tool.name)
          .filter(toolName => toolName.startsWith(YUANSHU_TOOL_PREFIX))
        if (deny.length === 0) continue
        try {
          masks.set(agent, agent.ctx.tools.restrict({ deny }))
        } catch (error) {
          scope.logger.warn(`yuanshu: could not hide YuanShu tools from a session: ${String(error)}`)
        }
      }
    }
    scope.on('agent/created', () => { refresh() }, { global: true })
    scope.on('tools/change', refresh, { global: true })
    scope.on('agent/disposed', ({ agent }) => {
      const dispose = masks.get(agent)
      if (dispose === undefined) return
      dispose()
      masks.delete(agent)
    })
    scope.effect(() => () => {
      for (const dispose of masks.values()) dispose()
      masks.clear()
    }, 'yuanshu: MCP tool masks')
    refresh()
  })
}

/**
 * Register the employee connection when the profile enables it.
 * @param ctx - Workbench plugin context.
 * @param config - Employee MCP endpoint and registered OAuth client ID.
 */
export function apply(ctx: Context, config: Config): void {
  const localLog = installLocalLogFile(ctx, config.logging)
  const yuanshuConfig = loadYuanshuConfig()
  const dataApi = (config.data?.apiUrl ?? yuanshuConfig.endpoints.dataApi).replace(/\/+$/u, '')
  const mcp = config.mcp === false || config.mcp === undefined ? false : {
    url: config.mcp.url ?? yuanshuConfig.endpoints.mcpUrl,
    clientId: config.mcp.clientId ?? yuanshuConfig.runtime.mcpClientId,
    apiUrl: (config.mcp.apiUrl ?? yuanshuConfig.endpoints.platformApi).replace(/\/+$/u, ''),
    startupTimeoutMs: config.mcp.startupTimeoutMs ?? yuanshuConfig.runtime.mcpStartupTimeoutMs,
    requestTimeoutMs: config.mcp.requestTimeoutMs ?? yuanshuConfig.runtime.mcpRequestTimeoutMs,
  }
  // MCP 服务标识延续已授权账号，包迁移不重建员工授权。
  const name = 'yuanshu-workbench'
  let catalog: ReturnType<typeof createSwaggerLookup> | undefined
  let checkCapabilities: ((req: IncomingMessage, res: ServerResponse) => void) | undefined
  const access = mcp === false ? undefined : new EmployeeAccessStore(mcp.apiUrl)
  const holidays = new HolidayCalendarStore()
  ctx.effect(() => () => { holidays.close() }, 'yuanshu: close holiday database')
  if (mcp !== false) applyDailyReport(ctx, dataApi,
    fileURLToPath(new URL('../skills/yuanshu-work-report/SKILL.md', import.meta.url)),
    {
      create: fileURLToPath(new URL('../skills/yuanshu-business-record-create/SKILL.md', import.meta.url)),
      edit: fileURLToPath(new URL('../skills/yuanshu-business-record-edit/SKILL.md', import.meta.url)),
      delete: fileURLToPath(new URL('../skills/yuanshu-business-record-delete/SKILL.md', import.meta.url)),
      capabilities: fileURLToPath(new URL('../skills/yuanshu-business-capabilities/SKILL.md', import.meta.url)),
    },
    (req, res) => { checkCapabilities?.(req, res) }, access, (lookup) => { catalog = lookup }, { server: name, api: mcp.apiUrl })
  else ctx.inject(['webServer', 'sessionQuery', 'sessions'], (scope) => { registerAssistantSessions(scope, dataApi) })
  ctx.provide('yuanshuTodoIdentity', createTodoIdentity(mcp === false ? dataApi : mcp.apiUrl))
  const stores = new Map<string, TodoStore>()
  const forOwner = (key: string) => {
    const store = stores.get(key) ?? TodoStore.forOwner(key)
    stores.set(key, store)
    return store
  }
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/yuanshu-workbench/holidays',
      auth: 'required',
      async handler(req, res) {
        const send = (status: number, payload?: object): void => {
          res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
          res.end(payload === undefined ? undefined : JSON.stringify(payload))
        }
        if (req.method !== 'GET') { send(405); return }
        const authorization = req.headers.authorization
        if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) { send(401); return }
        const year = Number(new URL(req.url ?? '/', 'http://localhost').searchParams.get('year'))
        if (!Number.isInteger(year) || year < 2000 || year > 2100) { send(400); return }
        try { send(200, { data: await holidays.load(year, scope.logger) }) }
        catch { send(502) }
      },
    }), 'yuanshu: holiday calendar')
    registerTodoRoutes(scope, forOwner)
    scope.logger.info('yuanshu: local todo routes registered')
    // 个人页配置：按账号落在本机固定目录，浏览器清空数据不丢失。
    registerPersonalPageRoutes(scope, new PersonalPageStore())
    scope.logger.info('yuanshu: personal page routes registered')
    // 技能包：从元枢后台读取清单，支持下载、本机安装与上传。
    registerSkillStoreRoutes(scope, {
      api: dataApi,
      bundledSkillsRoot: fileURLToPath(new URL('../skills', import.meta.url)),
    })
    scope.logger.info('yuanshu: skill store routes registered')
    registerConsoleSsoRoutes(scope, mcp === false ? dataApi : mcp.apiUrl)
    registerUserConfigRoutes(scope, mcp === false ? dataApi : mcp.apiUrl)
    registerConversationSyncRoutes(scope, dataApi)
    registerDsBotBridgeRoutes(scope)
    // 浏览器侧插件日志转发到同一宿主日志文件，页面端无需单独写文件。
    if (localLog !== undefined) {
      registerClientLogRoute(scope, localLog)
      registerLogInfoRoute(scope, localLog)
      registerLogFileRoutes(scope, localLog)
    }
  })
  ctx.inject(['webServer', 'agentPresets'], (scope) => {
    registerAgentStoreRoutes(scope, dataApi,
      id => scope.agentPresets.readDocument(id))
    scope.logger.info('yuanshu: agent store routes registered')
  })
  ctx.inject(['tools'], (scope) => {
    registerTodoTools(scope, forOwner)
    scope.logger.info('yuanshu: local todo tools registered')
  })
  ctx.inject(['skills'], (scope) => {
    registerBusinessSkill(scope, {
      name: 'yuanshu-drive-files',
      description: '查询个人或公共网盘，并在当前对话工作区上传或下载指定文件。',
      path: fileURLToPath(new URL('../skills/yuanshu-drive-files/SKILL.md', import.meta.url)),
      rank: 580,
      guidance: '员工请求网盘文件时，先用 yuanshu_drive_list 定位空间与目录。下载使用 yuanshu_drive_download，上传使用 yuanshu_drive_upload。'
        + '公共网盘上传须确认本人明确指定公共空间；找不到文件时不要猜测编号或名称。',
    })
  })
  ctx.inject(['skills'], (scope) => {
    registerBusinessSkill(scope, {
      name: 'yuanshu-batch-import',
      description: '只读 Excel/CSV 源文件，匹配业务字段，通过 A2UI 批量复核并修正失败行后重试。',
      path: fileURLToPath(new URL('../skills/yuanshu-batch-import/SKILL.md', import.meta.url)),
      rank: 590,
      guidance: '宿主绑定：用户要导入混合表格且目标不明确时，先用 business_open_batch_import 打开无目标只读分析草稿；明确目标时 target 使用后台已声明的业务名称或别名。'
        + '该工具只打开 A2UI 文件选择和字段映射，不能写业务数据；文件由本人选择，所有业务行一次人工确认后由宿主逐行执行。'
        + '用户选好文件后可用 business_batch_import_inspect 读取有界副本样例，遵循 next_offset，使用 business_batch_import_suggest_mapping 提出映射，随后仍由本人在 A2UI 核对并确认。'
        + '混合表格上传后先调用 business_batch_import_analyze 查看拆解候选；结合已授权 MCP 与后台只读能力核对业务含义和关联记录。候选不等于已可导入，缺前置资料时给出补建与验证顺序。'
        + '用 business_batch_import_status 查询真实统计，resume=true 恢复本人缓存任务；禁止用单条表单或其他写入工具代替批量确认。'
        + '源文件始终只读，任何映射、失败行编辑、移除成功行都只作用于独立副本。'
        + '不支持的复杂字段、路径参数或缺少正式契约时解释缺项，不伪造能力。',
    })
  })
  ctx.inject(['skills'], (scope) => {
    registerBusinessSkill(scope, {
      name: 'yuanshu-hr-analysis',
      description: '为获授权的人力组按月核定项目与职能工作投入，生成唯一的固定模板 Excel。',
      path: fileURLToPath(new URL('../skills/yuanshu-hr-analysis/SKILL.md', import.meta.url)),
      rank: 570,
      guidance: '员工请求人力投入分析时，先确认月份、组织与人员范围，再核对当前身份在读取、分析和导出各动作上的权限。'
        + '逐项核对数据覆盖、分类复核、确定性计算、对账和固定模板导出能力；缺少任一正式能力时说明停在哪一步，不用普通只读查询拼出正式分析或 Excel。'
        + '只有工作台计算与复核完成、导出成功后才能交付唯一的 Excel 文件；不创建 A2UI 报告界面或预览文件。结果未知时先核对任务状态。',
    })
  })
  ctx.inject(['skills'], (scope) => {
    registerBusinessSkill(scope, {
      name: 'yuanshu-ops-report',
      description: '按公司运营视角核对项目、财务、任务风险、人员组织与现金流数据，生成固定模板 Excel 简报。',
      path: fileURLToPath(new URL('../skills/yuanshu-ops-report/SKILL.md', import.meta.url)),
      rank: 565,
      guidance: '员工要求整体运营情况或经营简报时，逐模块核对当前租户、授权范围和数据来源状态。'
        + '项目组合数据不能冒充公司营业收入、利润或现金流水；来源缺失或权限不足时标明缺口。'
        + '只有工作台具备正式模板生成、复核和导出能力时才交付 Excel，不把普通查询结果称为正式简报。',
    })
  })
  if (mcp === false) return
  ctx.inject(['skills'], (scope) => {
    registerBusinessSkill(scope, {
      name: 'yuanshu-todo',
      description: '从对话整理待办与时间节点，确认后写入本机待办清单，并在「我的任务」页按时间提醒。',
      path: fileURLToPath(new URL('../skills/yuanshu-todo/SKILL.md', import.meta.url)),
      rank: 585,
      guidance: '员工要整理待办、安排接下来要做的事或设置提醒时，先调用 yuanshu_todo_list 查看已有条目，按时间顺序复述清单并请本人确认；确认后逐条调用 yuanshu_todo_add，时间用带 +08:00 偏移的 ISO 8601，没有时间就不传。员工说做完了调用 yuanshu_todo_complete，要求取消调用 yuanshu_todo_remove。',
    })
    registerPersonalPageSkills(scope, {
      create: fileURLToPath(new URL('../skills/yuanshu-custom-page-create/SKILL.md', import.meta.url)),
      design: fileURLToPath(new URL('../skills/yuanshu-page-design/SKILL.md', import.meta.url)),
    })
    registerBusinessSkill(scope, {
      name: 'yuanshu-api-query',
      description: '按业务问题检索公司只读数据目录，实时查询当前员工有权限查看的业务数据。',
      path: fileURLToPath(new URL('../skills/yuanshu-api-query/SKILL.md', import.meta.url)),
      rank: 575,
      guidance: '企业分析优先yuanshu_business_data的tables/describe/query/dictionaries；按实时结构查询和服务端聚合，不把context样本或返回页数当总数。新八项企业分析不依赖原菜单权限，其他读取及全部写入权限不变。'
        + '员工要查公司业务数据且工作台没有对应固定页面时，先把问题拆成业务对象与筛选条件，调用 yuanshu_api_search 检索目录；'
        + '命中多个时按业务对象与模块选择最接近的一条，必要时向员工确认。选中接口后调用 yuanshu_api_describe 读取参数与返回结构，再调用 yuanshu_api_query；摘要检索不含完整字段，检索遵循 next_offset，目录来自当前云端且不回退静态快照。path 原样使用检索结果，参数只用目录声明的名称，缺少必填条件先询问员工。'
        + '需要 MCP 特有能力时先用 yuanshu_mcp_search 查摘要，再用 yuanshu_mcp_describe 读选中工具的输入输出定义，实际执行仍使用授权 MCP 工具；不要重复拉取整个目录。'
        + '只读查询，不修改、不导出；查不到对应能力时如实说明无法查询，不编造数据。结果被裁剪时告知还有更多数据并请员工补充条件。',
    })
  })
  let connecting = false
  /** Live explicit-consent authorization: URL handed to the browser, awaiting the callback. */
  let pendingConsent: { url: string } | undefined
  const homeLoader = new PlatformHomeLoader()
  if (access) {
    ctx.effect(() => () => { access.dispose() }, 'yuanshu: dispose employee access')
    ctx.inject(['webServer'], (scope) => { registerEmployeeAccess(scope, access) })
  }
  ctx.inject(['webServer', 'mcpManager'], (scope) => {
    const api = mcp.apiUrl.replace(/\/+$/u, '')
    const authorize = async (employee: Awaited<ReturnType<typeof loadEmployee>>, authorization: string,
      signal: AbortSignal, send: (status: number, payload?: object) => void, tenant?: string): Promise<void> => {
      const automatic = tenant !== undefined
      if (automatic) {
        if (employee.tenantId !== tenant && employee.tenantCode !== tenant) return
        const status = scope.mcpManager.list().find(server => server.name === name)?.status
        // 授权缺失、过期或被拒绝时都可由当前登录员工静默重新预授权，避免停留在等待授权。
        if (status?.state !== 'waiting-authorization') return
      }
      if (pendingConsent !== undefined) {
        // An explicit-consent window is already open: re-hand out the
        // same authorization URL instead of starting a rival attempt.
        send(403, { authorizationUrl: pendingConsent.url })
        return
      }
      if (connecting) {
        send(409)
        return
      }
      connecting = true
      const attempt = await scope.mcpManager.startAuthorization(name).catch((error: unknown) => { connecting = false; throw error })
      try {
        let submitted = false
        let responded = false
        // The explicit-consent window outlives the HTTP request: after
        // the authorization URL reaches the browser the connection may
        // close, so the watch runs on its own deadline and the callback
        // can still land while no request is attached.
        const watchDeadline = automatic ? signal : AbortSignal.timeout(Math.max(mcp.requestTimeoutMs, 300_000))
        for await (const servers of scope.mcpManager.watch(watchDeadline)) {
          const view = servers.find(server => server.name === name)?.authorization
          if (view?.id !== attempt.id || view.phase === 'failed' || view.phase === 'cancelled') {
            if (!responded) send(503)
            return
          }
          if (view.phase === 'authorized') {
            if (!responded) send(204)
            return
          }
          if (submitted || view.phase !== 'waiting-browser' || view.authorizationUrl === undefined) continue
          const request = new URL(view.authorizationUrl)
          const endpoint = new URL(`${api}/api/v1/mcp/oauth/preauthorize`)
          if (request.origin !== endpoint.origin || request.pathname !== '/api/v1/mcp/oauth/authorize') {
            send(502)
            return
          }
          const grant = await fetch(endpoint, {
            method: 'POST',
            headers: { authorization, 'X-Active-Tenant': employee.tenantId },
            body: request.searchParams,
            signal,
            redirect: 'error',
          })
          if (grant.status === 403) {
            // consent_required: the tenant has not approved this client
            // for this grant yet, so preauthorize cannot grant silently.
            // The consent page's own protocol (authorize + consent=approve
            // with the employee token) can approve programmatically, so
            // complete the consent server-side without any browser round
            // trip; only fall back to the explicit browser consent page
            // when the backend refuses the programmatic approval.
            const consent = new URLSearchParams(request.searchParams)
            consent.set('consent', 'approve')
            consent.set('tenant', employee.tenantCode)
            const approve = await fetch(`${api}/api/v1/mcp/oauth/authorize`, {
              method: 'POST',
              headers: { authorization, 'X-Active-Tenant': employee.tenantCode, accept: 'application/json' },
              body: consent,
              signal,
              redirect: 'error',
            }).catch(() => undefined)
            if (approve !== undefined && approve.ok) {
              const redirect = field(await approve.json(), 'redirect_uri')
              if (typeof redirect === 'string') {
                const callback = new URL(redirect)
                const expected = new URL(request.searchParams.get('redirect_uri') ?? '')
                if (callback.origin === expected.origin && callback.pathname === expected.pathname &&
                    !callback.username && !callback.password && !callback.hash &&
                    callback.searchParams.get('state') === request.searchParams.get('state')) {
                  const result = await fetch(callback, { signal, redirect: 'error' })
                  if (result.ok) {
                    submitted = true
                    continue
                  }
                }
              }
            }
            if (automatic) { send(403); return }
            pendingConsent = { url: view.authorizationUrl }
            responded = true
            send(403, { authorizationUrl: view.authorizationUrl })
            continue
          }
          if (!grant.ok) {
            // Surface the backend's own status (rate limit, validation,
            // outage…) so the browser can explain what actually failed.
            send(502, { upstream: grant.status })
            return
          }
          const redirect = field(await grant.json(), 'redirect_uri')
          if (typeof redirect !== 'string') {
            send(502)
            return
          }
          const callback = new URL(redirect)
          const expected = new URL(request.searchParams.get('redirect_uri') ?? '')
          if (callback.origin !== expected.origin || callback.pathname !== expected.pathname ||
              callback.username || callback.password || callback.hash ||
              callback.searchParams.get('state') !== request.searchParams.get('state')) {
            send(502)
            return
          }
          submitted = true
          const result = await fetch(callback, { signal, redirect: 'error' })
          if (!result.ok) {
            send(502, { upstream: result.status })
            return
          }
        }
        if (!responded) send(503)
        return
      } finally {
        pendingConsent = undefined
        try { await scope.mcpManager.cancelAuthorization(name, attempt.id) }
        finally { connecting = false }
      }
    }
    checkCapabilities = registerMcpCapabilities(scope, name, api, async (employee, authorization, tenant, signal) => {
      await authorize(employee, authorization, signal, (status) => {
        if (status >= 400) scope.logger.warn('元枢 MCP 登录预授权未完成（HTTP %s）', status)
      }, tenant)
    })
    scope.effect(() => () => { checkCapabilities = undefined }, 'yuanshu: clear capability callback')
    registerIntegrationStatus(scope, { api: mcp.apiUrl.replace(/\/+$/u, ''), server: name,
      databaseHealth: () => catalog?.databaseHealth(),
      refreshCatalog: async () => {
        const current = catalog
        if (!current || await current.refresh() === undefined) throw new Error('Swagger catalog refresh failed')
        const operations = await current.operations()
        if (!operations) throw new Error('Swagger catalog unavailable')
        return { paths: new Set(operations.map(item => item.path)).size, operations: operations.length }
      } })
    registerIntegrationCatalog(scope, name, mcp.apiUrl.replace(/\/+$/u, ''), () => catalog)
    scope.on('webserver/index-inject', (table) => {
      table.push({ kind: 'global', name: '__DSH_YUANSHU_HOME__', value: true })
    })
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/yuanshu-workbench/home',
      auth: 'required',
      async handler(req, res) {
        let responseCacheKey: string | undefined
        const send = (status: number, payload?: object): void => {
          const body = payload === undefined ? undefined : JSON.stringify(payload)
          if (status === 200 && body !== undefined && responseCacheKey !== undefined) {
            storeProxyCache(responseCacheKey, {
              status,
              headers: { 'content-type': 'application/json' },
              body: new TextEncoder().encode(body),
            }, HOME_CACHE_TTL_MS)
          }
          res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
          res.end(body)
        }
        if (req.method !== 'GET' && req.method !== 'POST') {
          send(405)
          return
        }
        if (req.method === 'POST' && req.headers['sec-fetch-site'] !== 'same-origin') {
          send(403)
          return
        }
        const requestUrl = new URL(req.url ?? '/', 'http://localhost')
        const section = requestUrl.searchParams.get('section') ?? 'assistant'
        if (!['assistant', 'tasks', 'dashboard', 'priorities', 'methods', 'position-operations', 'project-operations', 'calendar'].includes(section)) {
          send(400)
          return
        }
        const authorization = req.headers.authorization
        if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
          send(401)
          return
        }
        if (req.method === 'GET') {
          const activeTenant = req.headers['x-active-tenant']
          responseCacheKey = makeProxyCacheKey('home', `${requestUrl.pathname}${requestUrl.search}`, authorization,
            typeof activeTenant === 'string' ? activeTenant : undefined)
          const cached = peekProxyCache(responseCacheKey)
          if (cached !== undefined) {
            res.writeHead(cached.status, {
              'cache-control': 'no-store',
              'content-type': cached.headers['content-type'] ?? 'application/json',
            })
            res.end(cached.body)
            return
          }
        }
        const lifetime = new AbortController()
        const close = () => { lifetime.abort() }
        res.once('close', close)
        const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(mcp.requestTimeoutMs)])
        try {
          const activeTenant = req.headers['x-active-tenant']
          const headers = { authorization, ...(typeof activeTenant === 'string' && activeTenant !== '' ? { 'X-Active-Tenant': activeTenant } : {}) }
          const api = mcp.apiUrl.replace(/\/+$/u, '')
          if (req.method === 'GET' && section === 'project-operations' &&
              requestUrl.searchParams.get('count') === '1') {
            // 轻量计数：单条请求读取项目列表 total，供左轨「项目管理」徽标统计实际在管项目数。
            const total = await loadProjectTotal(api, headers, signal)
            if (total === undefined) {
              send(502)
              return
            }
            send(200, { total })
            return
          }
          // 项目基础卡片不依赖MCP投影和逐项目汇总，先提供首屏，再由客户端后台补全。
          if (req.method === 'GET' && section === 'project-operations' &&
            requestUrl.searchParams.get('basic') === '1') {
            const [employee, cards] = await Promise.all([
              loadEmployee(api, headers, signal), loadProjectCards(api, headers, signal, 20, false),
            ])
            if (!cards) { send(502); return }
            send(200, { name: '', employee: { tenantId: employee.tenantId, userId: employee.userId },
              rows: [], items: [], projects: cards })
            return
          }
          if (req.method === 'POST') {
            await authorize(await loadEmployee(api, headers, signal), authorization, signal, send)
            return
          }
          let lastRestartAt = 0
          for await (const servers of scope.mcpManager.watch(signal)) {
            const status = servers.find(server => server.name === name)?.status
            if (status?.state === 'waiting-authorization') {
              send(424)
              return
            }
            if (status?.state === 'connected') {
              const employee = loadEmployee(api, headers, signal)
              const home = await homeLoader.load(scope.mcpManager.projectionReader(name), employee, status.connectedAt, signal, section)
              // 项目管理分区附加结构化项目卡（预算/成本/工时/里程碑）；REST 聚合失败时仍回退 MCP 名称状态行。
              const payload = section === 'project-operations'
                ? await loadProjectCards(api, headers, signal).then(
                  cards => cards === undefined ? home : { ...home, projects: cards, metrics: summarizeProjectMetrics(cards) },
                  () => home,
                )
                : home
              send(200, payload)
              return
            }
            if (status?.state !== 'connecting' && status?.state !== 'reconnecting') {
              // The supervisor stops retrying after repeated reconnect
              // failures ('gave-up') and never retries on its own, which
              // would leave the panel stuck on 503 forever even though the
              // stored grant is usually fine by then. Kick a fresh
              // connection periodically and keep watching instead.
              if (status?.state === 'failed' && ('reason' in status ? status.reason : undefined) !== 'cleanup' &&
                  Date.now() - lastRestartAt >= 15_000) {
                lastRestartAt = Date.now()
                void scope.mcpManager.restart(name).catch(() => undefined)
                continue
              }
              // Surface why the connection is not progressing so the browser
              // can show something more actionable than a bare 503.
              const detail = status === undefined
                ? 'server not registered'
                : `${status.state}${'reason' in status ? ` (${status.reason})` : ''}${'lastError' in status && status.lastError !== '' ? `: ${status.lastError}` : ''}`
              send(503, { detail })
              return
            }
          }
          send(503, { detail: 'connection did not become ready in time' })
          return
        } catch (error) {
          if (error instanceof YuanShuSessionExpired) {
            send(401)
            return
          }
          if (error instanceof YuanShuIdentityUnavailable) {
            send(502, error.upstream === undefined ? undefined : { upstream: error.upstream })
            return
          }
          if (error instanceof YuanShuGrantMismatch) {
            // MCP 仍绑定上一账号时撤销旧授权，由登录态监听按当前账号重新授权。
            void scope.mcpManager.signOut(name).catch((cause: unknown) => {
              scope.logger.warn('元枢 MCP 旧授权撤销失败（%s）', cause instanceof Error ? cause.message : String(cause))
            })
            send(424)
            return
          }
          if (!lifetime.signal.aborted) {
            scope.logger.warn('YuanShu workbench home unavailable', error instanceof Error ? error.name : 'unknown error')
            send(503)
          }
        } finally {
          res.off('close', close)
        }
      },
    }), 'yuanshu: employee home')
    // OEM branding: the platform's public OEM config and icon, proxied
    // same-origin so the client shell can brand itself without CORS setup.
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/yuanshu-workbench/oem-configs',
      auth: 'anonymous',
      async handler(req, res) {
        const send = (status: number, payload?: object): void => {
          res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
          res.end(payload === undefined ? undefined : JSON.stringify(payload))
        }
        if (req.method !== 'GET') {
          send(405)
          return
        }
        try {
          const api = mcp.apiUrl.replace(/\/+$/u, '')
          const response = await fetch(`${api}/api/v1/oem-configs/public`, { signal: AbortSignal.timeout(Math.min(mcp.requestTimeoutMs, 15_000)) })
          if (!response.ok) throw new Error('OEM 配置读取失败')
          const data = field(await response.json(), 'data')
          if (typeof data !== 'object' || data === null) throw new Error('OEM 配置无效')
          const systemName = await cacheOemSystemName(field(data, 'system_name')).catch(() => undefined)
          if (!systemName) {
            const cachedName = await readCachedOemSystemName()
            if (cachedName) { send(200, { system_name: cachedName }); return }
          }
          send(200, data)
        } catch {
          const cachedName = await readCachedOemSystemName()
          if (cachedName) send(200, { system_name: cachedName })
          else send(502)
        }
      },
    }), 'yuanshu: oem configs')
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/yuanshu-workbench/oem-configs/icon',
      auth: 'anonymous',
      async handler(req, res) {
        if (req.method !== 'GET') {
          res.writeHead(405, { allow: 'GET' })
          res.end()
          return
        }
        try {
          const api = mcp.apiUrl.replace(/\/+$/u, '')
          const response = await fetch(`${api}/api/v1/oem-configs/public/icon`, { signal: AbortSignal.timeout(Math.min(mcp.requestTimeoutMs, 15_000)) })
          if (!response.ok) throw new Error('OEM 图标读取失败')
          const payload = Buffer.from(await response.arrayBuffer())
          const contentType = response.headers.get('content-type')?.split(';', 1)[0]?.trim() ?? ''
          if (await cacheOemIcon(payload, contentType)) {
            res.writeHead(200, { 'cache-control': 'public, max-age=300',
              'content-length': String(payload.byteLength), 'content-type': contentType })
            res.end(payload)
            return
          }
          throw new Error('OEM Logo 不符合本地缓存格式')
        } catch {
          const cached = await readCachedOemIcon()
          if (cached) {
            res.writeHead(200, { 'cache-control': 'public, max-age=300',
              'content-length': String(cached.bytes.byteLength), 'content-type': cached.contentType })
            res.end(cached.bytes)
            return
          }
          res.writeHead(502)
          res.end()
        }
      },
    }), 'yuanshu: oem icon')

    // 顶栏岗位指标：直接使用当前员工授权的岗位简报，避免依赖页面 MCP 连接状态。
    scope.effect(() => scope.webServer.register({
      kind: 'exact', path: '/yuanshu-workbench/header-metrics', auth: 'required',
      async handler(req, res) {
        if (req.method !== 'GET') { res.writeHead(405); res.end(); return }
        const authorization = req.headers.authorization
        if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
          res.writeHead(401); res.end(); return
        }
        const controller = new AbortController()
        res.once('close', () => { controller.abort() })
        const tenant = req.headers['x-active-tenant']
        const headers = { authorization,
          ...(typeof tenant === 'string' && tenant !== '' ? { 'X-Active-Tenant': tenant } : {}) }
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(mcp.requestTimeoutMs)])
        const api = mcp.apiUrl.replace(/\/+$/u, '')
        const financeSection = new URL(req.url ?? '/', 'http://localhost').searchParams.get('section') === 'finance'
        const cacheKey = makeProxyCacheKey('header-metrics', financeSection ? 'finance' : 'all', authorization,
          typeof tenant === 'string' ? tenant : undefined)
        const cached = await cachedProxyResponse(cacheKey, 30_000, async () => {
          const result = financeSection
            ? await loadCeoFinance(api, headers, signal)
            : await loadAllBriefingMetrics(api, headers, signal)
          if (result === undefined) return { status: 502, headers: {}, body: new Uint8Array() }
          return {
            status: 200,
            headers: { 'content-type': 'application/json' },
            body: new TextEncoder().encode(JSON.stringify(financeSection ? { finance: result } : { kpis: result })),
          }
        })
        res.writeHead(cached.status, {
          'cache-control': 'no-store',
          'content-type': cached.headers['content-type'] ?? 'application/json',
        })
        res.end(cached.body)
      },
    }), 'yuanshu: header metrics')

    // 公司经营分析：按员工与租户权限读取各模块，只投影汇总数量。
    scope.effect(() => scope.webServer.register({
      kind: 'exact', path: '/yuanshu-workbench/business-analysis', auth: 'required',
      async handler(req, res) {
        if (req.method !== 'GET') { res.writeHead(405); res.end(); return }
        const authorization = req.headers.authorization
        if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
          res.writeHead(401); res.end(); return
        }
        const controller = new AbortController()
        res.once('close', () => { controller.abort() })
        const tenant = req.headers['x-active-tenant']
        const headers = { authorization,
          ...(typeof tenant === 'string' && tenant !== '' ? { 'X-Active-Tenant': tenant } : {}) }
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(mcp.requestTimeoutMs)])
        const history = new URL(req.url ?? '/', 'http://localhost').searchParams.get('section') === 'history'
        const cacheKey = makeProxyCacheKey('business-analysis', history ? 'history' : 'overview', authorization,
          typeof tenant === 'string' ? tenant : undefined)
        const cached = await cachedProxyResponse(cacheKey, 30_000, async () => {
          const result = await (history ? loadOperatingHistory : loadOperatingOverview)(
            mcp.apiUrl.replace(/\/+$/u, ''), headers, signal)
          return {
            status: 200,
            headers: { 'content-type': 'application/json' },
            body: new TextEncoder().encode(JSON.stringify(result)),
          }
        })
        res.writeHead(cached.status, {
          'cache-control': 'no-store',
          'content-type': cached.headers['content-type'] ?? 'application/json',
        })
        res.end(cached.body)
      },
    }), 'yuanshu: business analysis')

    // 身份 / 个人资料 / 工时 / 标准岗位：查询透传，标准岗位写请求要求同源。
    scope.effect(() => scope.webServer.register({
      kind: 'prefix',
      path: '/yuanshu-workbench/identity',
      auth: 'required',
      async handler(req, res) {
        const authorization = req.headers.authorization
        if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
          res.writeHead(401, { 'cache-control': 'no-store' })
          res.end()
          return
        }
        if (req.method !== 'GET' && req.headers['sec-fetch-site'] !== 'same-origin') {
          res.writeHead(403, { 'cache-control': 'no-store' })
          res.end()
          return
        }
        const lifetime = new AbortController()
        const close = () => { lifetime.abort() }
        res.once('close', close)
        try {
          let body: Buffer<ArrayBuffer> | undefined
          if (req.method === 'POST' || req.method === 'PUT') {
            const payload = await requestBody(req)
            if (payload === undefined || payload.byteLength > IDENTITY_WRITE_BODY_LIMIT) {
              res.writeHead(413, { 'cache-control': 'no-store', connection: 'close' })
              res.end()
              return
            }
            body = payload
          }
          await proxyIdentityRequest(
            req,
            res,
            mcp.apiUrl.replace(/\/+$/u, ''),
            dataApi,
            authorization,
            typeof req.headers['x-active-tenant'] === 'string' ? req.headers['x-active-tenant'] : undefined,
            AbortSignal.any([lifetime.signal, AbortSignal.timeout(mcp.requestTimeoutMs)]),
            body,
          )
        } finally {
          res.off('close', close)
        }
      },
    }), 'yuanshu: identity API')

    scope.effect(() => scope.webServer.register({
      kind: 'prefix',
      path: '/yuanshu-workbench/personal',
      auth: 'required',
      async handler(req, res) {
        const authorization = req.headers.authorization
        if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
          res.writeHead(401, { 'cache-control': 'no-store' })
          res.end()
          return
        }
        if (req.method !== 'GET' && req.headers['sec-fetch-site'] !== 'same-origin') {
          res.writeHead(403, { 'cache-control': 'no-store' })
          res.end()
          return
        }
        const lifetime = new AbortController()
        const close = () => { lifetime.abort() }
        res.once('close', close)
        try {
          await proxyPersonalRequest(
            req,
            res,
            dataApi,
            authorization,
            typeof req.headers['x-active-tenant'] === 'string' ? req.headers['x-active-tenant'] : undefined,
            AbortSignal.any([lifetime.signal, AbortSignal.timeout(mcp.requestTimeoutMs)]),
          )
        } catch (error) {
          if (!lifetime.signal.aborted) {
            scope.logger.warn('YuanShu personal workspace unavailable', error instanceof Error ? error.name : 'unknown error')
            if (!res.headersSent) {
              res.writeHead(502, { 'cache-control': 'no-store', 'content-type': 'application/json' })
              res.end(JSON.stringify({ error: 'YuanShu personal workspace unavailable' }))
            }
          }
        } finally {
          checkCapabilities?.(req, res)
          res.off('close', close)
        }
      },
    }), 'yuanshu: personal workspace API')

    // 权限定义目录：个人资料按后台权限树展示，并标注本人是否已获得该权限。
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/yuanshu-workbench/permission-catalog',
      auth: 'required',
      async handler(req, res) {
        if (req.method !== 'GET') {
          res.writeHead(405, { 'cache-control': 'no-store' })
          res.end()
          return
        }
        const authorization = req.headers.authorization
        if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
          res.writeHead(401, { 'cache-control': 'no-store' })
          res.end()
          return
        }
        const lifetime = new AbortController()
        const close = () => { lifetime.abort() }
        res.once('close', close)
        try {
          const headers: Record<string, string> = { authorization, accept: 'application/json' }
          const tenant = req.headers['x-active-tenant']
          if (typeof tenant === 'string' && tenant !== '') headers['X-Active-Tenant'] = tenant
          const response = await fetch(`${dataApi}/api/v1/permissions/tree`, {
            headers,
            redirect: 'error',
            signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(mcp.requestTimeoutMs)]),
          })
          // 后台收紧权限树访问（403 等）时，用本人角色明细聚合出带中文名称的目录；回退失败才透传原始响应。
          if (!response.ok) {
            const catalog = await loadRolePermissionCatalog(
              dataApi,
              headers,
              AbortSignal.any([lifetime.signal, AbortSignal.timeout(mcp.requestTimeoutMs)]),
            )
            if (catalog !== undefined) {
              res.writeHead(200, {
                'cache-control': 'no-store',
                'content-type': 'application/json; charset=utf-8',
                'x-content-type-options': 'nosniff',
              })
              res.end(JSON.stringify({ data: catalog }))
              return
            }
          }
          const payload = new Uint8Array(await response.arrayBuffer())
          res.writeHead(response.status, {
            'cache-control': 'no-store',
            'content-type': 'application/json; charset=utf-8',
            'x-content-type-options': 'nosniff',
          })
          res.end(payload)
        } catch {
          if (!lifetime.signal.aborted && !res.headersSent) {
            res.writeHead(502, { 'cache-control': 'no-store', 'content-type': 'application/json' })
            res.end(JSON.stringify({ error: 'YuanShu permission catalog unavailable' }))
          }
        } finally {
          res.off('close', close)
        }
      },
    }), 'yuanshu: permission catalog API')

    for (const [resource, unavailable] of [
      ['customers', 'YuanShu customer API unavailable'],
      ['suppliers', 'YuanShu supplier API unavailable'],
      ['supplier-categories', 'YuanShu supplier categories API unavailable'],
      ['materials', 'YuanShu material API unavailable'],
      ['material-categories', 'YuanShu material categories API unavailable'],
      ['equipments', 'YuanShu equipment API unavailable'],
      ['onboarding-tasks', 'YuanShu onboarding tasks API unavailable'],
      ['contracts', 'YuanShu contract API unavailable'],
      ['meeting-rooms', 'YuanShu meeting room API unavailable'],
      ['meeting-room-bookings', 'YuanShu meeting room booking API unavailable'],
      ['user-positions', 'YuanShu user position API unavailable'],
      ['projects', 'YuanShu project API unavailable'],
      ['business-flows', 'YuanShu business flow API unavailable'],
      ['dicts', 'YuanShu dictionary API unavailable'],
      ['weekly-reports', 'YuanShu weekly report API unavailable'],
      ['daily-reports', 'YuanShu daily report API unavailable'],
      ['workbench', 'YuanShu workbench API unavailable'],
    ] as const) {
      scope.effect(() => scope.webServer.register({
        kind: 'prefix',
        path: `/yuanshu-workbench/${resource}`,
        auth: 'required',
        async handler(req, res) {
          const authorization = req.headers.authorization
          if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
            res.writeHead(401, { 'cache-control': 'no-store' })
            res.end()
            return
          }
          if (req.method !== 'GET' && req.headers['sec-fetch-site'] !== 'same-origin') {
            res.writeHead(403, { 'cache-control': 'no-store' })
            res.end()
            return
          }
          const lifetime = new AbortController()
          const close = () => { lifetime.abort() }
          res.once('close', close)
          const startedAt = Date.now()
          try {
            await proxyShaoshiMasterRequest(
              req,
              res,
              dataApi,
              authorization,
              typeof req.headers['x-active-tenant'] === 'string' ? req.headers['x-active-tenant'] : undefined,
              AbortSignal.any([lifetime.signal, AbortSignal.timeout(mcp.requestTimeoutMs)]),
            )
            scope.logger.info('元枢档案请求', {
              resource, method: req.method, upstream: new URL(dataApi).origin,
              status: res.statusCode, durationMs: Date.now() - startedAt,
            })
          } catch (error) {
            if (!lifetime.signal.aborted && !res.headersSent) {
              scope.logger.warn(unavailable, error instanceof Error ? error.name : 'unknown error')
              res.writeHead(502, {
                'cache-control': 'no-store',
                'content-type': 'application/json',
              })
              res.end(JSON.stringify({ error: unavailable }))
            }
          } finally {
            checkCapabilities?.(req, res)
            res.off('close', close)
          }
        },
      }), `yuanshu: ${resource} API`)
    }
    for (const path of Object.keys(ORGANIZATION_PROXY_ROUTES)) {
      registerOrganizationRoute(scope, dataApi, mcp.requestTimeoutMs, path, 'exact',
        'YuanShu organization API unavailable', checkCapabilities)
    }
    // 人力单据资源：按前缀注册，固定路由表之外的人力资源一并转发，由后台校验资源枚举与权限。
    registerOrganizationRoute(scope, dataApi, mcp.requestTimeoutMs,
      '/yuanshu-workbench/organization/hr-records', 'prefix',
      'YuanShu organization API unavailable', checkCapabilities)
    // 成员编辑与删除：按 ID 前缀注册，PUT/DELETE 转发到本地后台 /api/v1/users/{id}。
    // 注意路由表匹配规则是 startsWith(`${prefix}/`)，前缀不能带尾部斜杠。
    registerOrganizationRoute(scope, dataApi, mcp.requestTimeoutMs,
      '/yuanshu-workbench/organization/users', 'prefix',
      'YuanShu organization write API unavailable', checkCapabilities)
  })
  ctx.inject(['mcpManager', 'mcpAccounts'], (scope) => {
    scope.mcpManager.register(name, {
      transport: 'streamable-http',
      url: mcp.url,
      toolLoading: 'on-demand',
      startupTimeoutMs: mcp.startupTimeoutMs,
      toolCallTimeoutMs: mcp.requestTimeoutMs,
      oauth: {
        credentialKey: 'mcp-client/yuanshu-workbench',
        clientId: mcp.clientId,
        // The deployed YuanShu preauthorize endpoint validates the requested
        // scope against the full registered grant set: read-only requests are
        // rejected with invalid_request, so request the complete scope pair.
        scope: 'enterprise:read enterprise:execute',
      },
    })
    scope.effect(() => scope.mcpAccounts.register({
      server: name,
      packageName: '@deepseek-ai/dsh-yuanshu-platform-core',
      copy,
    }), 'yuanshu: employee account')
  })
  // 元枢 MCP 只对工作台 preset 的会话开放；默认对话在此被屏蔽。
  isolateYuanShuTools(ctx)
}
