/** 以当前员工身份启动 MCP 接入并缓存已验证的服务目录。 */
import { mcpBusinessData } from './capability-catalog/business-result.ts'
import { CapabilityCatalogStore } from './capability-catalog/store.ts'
import { mcpCapabilityEntries } from './capability-catalog/projection.ts'
import { createHash } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadEmployee } from './employee.ts'
import { field } from './business-forms/model.ts'
import type { Employee } from './platform-home.ts'

const freshnessMs = 300_000

export interface CapabilityListing {
  readonly toolNames: readonly string[]
  readonly truncated: boolean
}

/**
 * 判断 MCP 工作台投影是否属于当前登录员工。
 * @param profile - workbench_profile 返回的数据。
 * @param employee - 由当前浏览器登录凭证确认的员工。
 * @returns 员工标识和租户均一致时返回 true。
 */
export function mcpProfileMatches(profile: unknown,
  employee: { readonly userId: number; readonly tenantId: string }): boolean {
  return field(profile, 'user_id') === employee.userId && field(profile, 'tenant_id') === employee.tenantId
}

/**
 * 解包 MCP 工作台资料投影结果，兼容结构化内容与业务结果包装。
 * @param result - MCP 工具返回结果。
 * @returns 工作台资料数据。
 */
export function parseWorkbenchProfile(result: unknown): unknown {
  const data = field(field(result, 'structuredContent'), 'data')
  return data !== undefined ? data : mcpBusinessData(result)
}

function loginKey(req: IncomingMessage): string | undefined {
  const { authorization, 'x-active-tenant': tenant } = req.headers
  if (!authorization || !/^Bearer [^\s]+$/u.test(authorization) || typeof tenant !== 'string' || !tenant) return undefined
  return createHash('sha256').update(authorization).update('\0').update(tenant).digest('hex')
}

/** 登录启动一次预授权与发现；后续业务请求只刷新同一登录会话的目录。
 * @param ctx - 提供 MCP 管理器和同源宿主路由。
 * @param name - 已注册的 MCP 服务名。
 * @param api - 元枢后台地址。
 * @param authorize - 使用经后台验证的员工凭证请求登录预授权。
 * @returns 当前登录会话遇到业务请求失败时的目录刷新回调。
 */
export function registerMcpCapabilities(ctx: Context, name: string, api: string,
  authorize: (employee: Employee, authorization: string, tenant: string, signal: AbortSignal) => Promise<void>) {
  const catalogStore = new CapabilityCatalogStore()
  const lifetime = new AbortController()
  ctx.effect(() => () => { lifetime.abort(); catalogStore.close() }, 'yuanshu: close capability discovery')
  let current: {
    key: string
    cache: McpCapabilities
    load: () => Promise<CapabilityListing | undefined>
    lifetime: AbortController
    /** 用本次上报的登录令牌重试静默授权：元枢授权被拒或过期后令牌可能已轮换。 */
    reauthorize: (authorization: string) => void
  } | undefined
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact', path: '/yuanshu-workbench/mcp-capabilities/login', auth: 'required',
    handler(req, res) {
      const key = loginKey(req)
      if (req.method !== 'POST' || req.headers['sec-fetch-site'] !== 'same-origin' || !key) {
        res.writeHead(req.method !== 'POST' ? 405 : 403).end()
        return
      }
      if (current?.key === key) {
        // 同一登录会话再次上报：授权被拒或过期时用本次令牌立即重试，
        // 避免宿主沿用旧令牌停在等待授权。
        current.reauthorize(req.headers.authorization ?? '')
        if (ctx.mcpManager.list().some(server => server.name === name && server.status.state === 'connected')) {
          void current.cache.read(current.load)
        }
      } else {
        current?.lifetime.abort()
        const login = new AbortController()
        let authorization = req.headers.authorization ?? ''
        const tenant = String(req.headers['x-active-tenant'])
        const stateOf = (): string | undefined => ctx.mcpManager.list().find(server => server.name === name)?.status.state
        const load = async () => {
          const signal = AbortSignal.any([lifetime.signal, login.signal, AbortSignal.timeout(30_000)])
          const employee = await loadEmployee(api, { authorization, 'X-Active-Tenant': tenant }, signal)
          if (current?.key !== key) return undefined
          const read = ctx.mcpManager.projectionReader(name)
          const profile = parseWorkbenchProfile(await read('workbench_profile', signal))
          signal.throwIfAborted()
          if (!mcpProfileMatches(profile, employee)) {
            // 当前 MCP 授权仍属于上一登录账号：撤销旧授权，让连接回到等待授权状态并由新账号重新预授权。
            ctx.logger.info('元枢 MCP 授权账号与当前登录账号不一致，撤销旧授权并重新授权')
            try {
              await ctx.mcpManager.signOut(name)
            } catch (error) {
              ctx.logger.warn('元枢 MCP 旧授权撤销失败（%s）', error instanceof Error ? error.message : String(error))
            }
            return undefined
          }
          const toolNames = await ctx.mcpManager.refreshCatalog(name)
          signal.throwIfAborted()
          signal.throwIfAborted()
          catalogStore.replace(`mcp:${api}:${name}:${employee.tenantId}:${employee.userId}`,
            { checkedAt: Date.now(), etag: null, modified: null, document: null }, mcpCapabilityEntries(ctx.mcpManager.catalogTools(name)))
          ctx.logger.info('元枢 MCP 服务目录已更新，共 %s 个工具', toolNames.length)
          return { toolNames, truncated: false }
        }
        const signal = AbortSignal.any([lifetime.signal, login.signal])
        const retryBaseMs = 30_000
        const retryMaxMs = 300_000
        let retryDelayMs = retryBaseMs
        let lastAttemptAt = 0
        let authorizing = false
        const attemptAuthorization = async (state: string | undefined): Promise<void> => {
          if (state !== 'waiting-authorization' || authorizing) return
          const now = Date.now()
          if (now - lastAttemptAt < retryDelayMs) return
          lastAttemptAt = now
          authorizing = true
          try {
            const grantSignal = AbortSignal.any([signal, AbortSignal.timeout(30_000)])
            const employee = await loadEmployee(api, { authorization, 'X-Active-Tenant': tenant }, grantSignal)
            grantSignal.throwIfAborted()
            await authorize(employee, authorization, tenant, grantSignal)
            retryDelayMs = retryBaseMs
          } catch (error) {
            if (!signal.aborted) {
              retryDelayMs = Math.min(retryDelayMs * 2, retryMaxMs)
              ctx.logger.warn('元枢 MCP 自动重新授权未完成（%s）', error instanceof Error ? error.name : 'unknown')
            }
          } finally {
            authorizing = false
          }
        }
        const entry = {
          key, cache: new McpCapabilities(), load, lifetime: login,
          reauthorize: (next: string): void => {
            authorization = next
            lastAttemptAt = 0
            retryDelayMs = retryBaseMs
            void attemptAuthorization(stateOf())
          },
        }
        current = entry
        const retryTimer = setInterval(() => {
          if (current !== entry) return
          void attemptAuthorization(stateOf())
        }, 30_000)
        retryTimer.unref()
        signal.addEventListener('abort', () => { clearInterval(retryTimer) }, { once: true })
        void (async () => {
          let wasConnected = false
          for await (const servers of ctx.mcpManager.watch(signal)) {
            if (current !== entry) break
            const status = servers.find(server => server.name === name)?.status
            await attemptAuthorization(status?.state)
            if (status?.state === 'connected') {
              if (!wasConnected) await entry.cache.read(load)
              wasConnected = true
            } else {
              if (status?.state === 'waiting-authorization') entry.cache.reset()
              wasConnected = false
            }
          }
        })().catch((error: unknown) => {
          if (!signal.aborted) ctx.logger.warn('元枢 MCP 登录初始化未完成（%s）', error instanceof Error ? error.name : 'unknown')
        })
      }
      res.writeHead(202, { 'cache-control': 'no-store' }).end()
    },
  }), 'yuanshu: discover capabilities after login')
  return (req: IncomingMessage, res: ServerResponse) => {
    if (res.statusCode < 400 || !res.headersSent) return
    if (current && current.key === loginKey(req) &&
        ctx.mcpManager.list().some(server => server.name === name && server.status.state === 'connected')) {
      void current.cache.read(current.load)
    }
  }
}

/** 合并同一登录会话的刷新；失败也限制尝试频率，工况恢复后再按需发现。 */
export class McpCapabilities {
  private lastAttempt = -Infinity
  private pending?: Promise<CapabilityListing | undefined>
  private value?: { readonly at: number; readonly listing: CapabilityListing }

  /** 丢弃目录缓存并解除刷新频率限制，供账号切换重新授权后立即读取。 */
  reset(): void {
    delete this.value
    this.lastAttempt = -Infinity
  }

  /** 优先返回五分钟内的成功目录，过期后最多并发一次请求。 */
  read(load: () => Promise<CapabilityListing | undefined>, now = Date.now): Promise<CapabilityListing | undefined> {
    if (this.value && now() - this.value.at < freshnessMs) return Promise.resolve(this.value.listing)
    if (this.pending) return this.pending
    if (now() - this.lastAttempt < freshnessMs) return Promise.resolve(undefined)
    this.lastAttempt = now()
    this.pending = Promise.resolve().then(load).then((listing) => {
      if (listing) this.value = { at: now(), listing }
      return listing
    }, () => undefined).finally(() => { delete this.pending })
    return this.pending
  }
}
