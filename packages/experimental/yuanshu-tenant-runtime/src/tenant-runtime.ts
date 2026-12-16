/** 按登录租户挂载插件目录：tenants/<租户标识>/tenant.json 与 cordis.patch.yml。 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cordis-plugin-loader'
import type { EntryOptions } from '@deepseek-ai/cordis-plugin-loader'
import { parseEntryYaml } from '@deepseek-ai/cordis-plugin-include'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { TenantIdentityUnavailable, TenantMismatch, TenantSessionExpired, verifyTenant } from './identity.ts'

/** 租户目录校验或挂载失败的类型；路由据此选择状态码。 */
export type TenantRuntimeErrorCode =
  | 'directory-missing' | 'manifest-invalid' | 'patch-invalid'
  | 'entry-conflict' | 'entry-missing' | 'mount-failed' | 'loader-unavailable'

/** 租户目录或在运行期挂载失败；消息直接指出租户与具体路径。 */
export class TenantRuntimeError extends Error {
  /**
   * @param code - 失败类别。
   * @param message - 可操作的说明。
   */
  constructor(readonly code: TenantRuntimeErrorCode, message: string) {
    super(message)
    this.name = 'TenantRuntimeError'
  }
}

/** 租户标识与目录名一致；只接受字母、数字、下划线与连字符。 */
const TENANT_ID = /^[A-Za-z0-9_-]{1,64}$/u

/** 租户清单；entries 给出时只启用其中列出的条目。 */
export interface TenantManifest {
  /** 必须等于目录名与登录令牌报告的租户标识。 */
  readonly id: string
  /** 工作台显示名。 */
  readonly name?: string
  /** 可选的启用清单，只收窄 cordis.patch.yml 中插入的条目。 */
  readonly entries?: readonly string[]
}

/** 对已有条目允许的覆盖字段；禁用外部插件或替换其配置。 */
export interface TenantOverrideChanges {
  readonly disabled?: boolean | null
  readonly config?: unknown
}

/** update 接受的条目改法；未覆盖的键用 null 删除。 */
export type TenantEntryPatch = TenantOverrideChanges

/** 一次租户挂载要执行的动作。 */
export type TenantAction =
  | { readonly kind: 'insert'; readonly options: EntryOptions }
  | { readonly kind: 'override'; readonly id: string; readonly changes: TenantOverrideChanges }

/** 校验后的租户挂载计划。 */
export interface TenantPlan {
  readonly tenant: string
  readonly name?: string
  readonly actions: readonly TenantAction[]
}

/** 挂载计划所需的加载器操作；生产实现转发到 ctx.loader，测试可替换。 */
export interface TenantLoader {
  has(id: string): boolean
  snapshot(id: string): EntryOptions | undefined
  create(options: EntryOptions): Promise<unknown>
  update(id: string, changes: TenantEntryPatch): Promise<unknown>
  remove(id: string): void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 解析结果中递归的 !!js 表达式在运行期没有求值环境，直接拒绝。 */
function containsExpression(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsExpression)
  if (!isRecord(value)) return false
  if ('__jsExpr' in value) return true
  return Object.values(value).some(containsExpression)
}

function parseManifest(text: string, dir: string): TenantManifest {
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch (_error) {
    throw new TenantRuntimeError('manifest-invalid', `租户目录 ${dir} 的 tenant.json 不是有效的 JSON`)
  }
  if (!isRecord(parsed) || typeof parsed.id !== 'string' || parsed.id === '') {
    throw new TenantRuntimeError('manifest-invalid', `租户目录 ${dir} 的 tenant.json 缺少字符串字段 id`)
  }
  if (parsed.name !== undefined && typeof parsed.name !== 'string') {
    throw new TenantRuntimeError('manifest-invalid', `租户目录 ${dir} 的 tenant.json 中 name 必须是字符串`)
  }
  if (parsed.entries !== undefined && (!Array.isArray(parsed.entries) || parsed.entries.some(item => typeof item !== 'string' || item === ''))) {
    throw new TenantRuntimeError('manifest-invalid', `租户目录 ${dir} 的 tenant.json 中 entries 必须是字符串数组`)
  }
  return {
    id: parsed.id,
    ...(parsed.name === undefined ? {} : { name: parsed.name }),
    ...(parsed.entries === undefined ? {} : { entries: parsed.entries as readonly string[] }),
  }
}

function parseInserted(entry: unknown, tenant: string): EntryOptions {
  if (!isRecord(entry)) throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的插件条目必须是对象`)
  const { id, name, config, disabled, group, inject } = entry
  if (typeof id !== 'string' || !TENANT_ID.test(id)) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的插件条目 id 无效：${String(id)}`)
  }
  if (typeof name !== 'string' || name.trim() === '') {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的条目 ${id} 缺少有效的 name`)
  }
  if (disabled !== undefined && typeof disabled !== 'boolean' && disabled !== null) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的条目 ${id} 中 disabled 必须是布尔值`)
  }
  if (group !== undefined && typeof group !== 'boolean' && group !== null) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的条目 ${id} 中 group 必须是布尔值`)
  }
  const allowed = new Set(['id', 'name', 'config', 'disabled', 'group', 'inject'])
  const extra = Object.keys(entry).filter(key => !allowed.has(key))
  if (extra.length) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的条目 ${id} 含不支持的字段：${extra.join('、')}`)
  }
  return {
    id, name,
    ...(config === undefined ? {} : { config }),
    ...(disabled === undefined ? {} : { disabled }),
    ...(group === undefined ? {} : { group }),
    ...(inject === undefined ? {} : { inject }),
  }
}

function parseOverride(id: unknown, rest: Record<string, unknown>, tenant: string): TenantAction {
  if (typeof id !== 'string' || !TENANT_ID.test(id)) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的覆盖条目 id 无效：${String(id)}`)
  }
  if ('name' in rest || 'insert' in rest) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的覆盖条目 ${id} 只能修改 disabled 与 config`)
  }
  const extra = Object.keys(rest).filter(key => key !== 'disabled' && key !== 'config')
  if (extra.length) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的覆盖条目 ${id} 含不支持的字段：${extra.join('、')}`)
  }
  if (!('disabled' in rest) && !('config' in rest)) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的覆盖条目 ${id} 没有 disabled 或 config`)
  }
  if ('disabled' in rest && typeof rest.disabled !== 'boolean' && rest.disabled !== null) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenant} 的覆盖条目 ${id} 中 disabled 必须是布尔值`)
  }
  return {
    kind: 'override',
    id,
    changes: {
      ...(rest.disabled === undefined ? {} : { disabled: rest.disabled as boolean | null }),
      ...(rest.config === undefined ? {} : { config: rest.config }),
    },
  }
}

/**
 * 读取并校验一个租户目录的挂载计划。
 * @param root - 存放各租户目录的根目录。
 * @param tenantId - 登录令牌确认的租户标识，同时是目录名。
 * @returns 校验后的挂载计划。
 * @throws {@link TenantRuntimeError} 目录缺失或清单、补丁不合法时。
 */
export function readTenantPlan(root: string, tenantId: string): TenantPlan {
  const dir = join(root, tenantId)
  const manifestPath = join(dir, 'tenant.json')
  if (!existsSync(manifestPath)) {
    throw new TenantRuntimeError('directory-missing', `租户 ${tenantId} 没有插件目录 ${dir}`)
  }
  const manifest = parseManifest(readFileSync(manifestPath, 'utf8'), dir)
  if (manifest.id !== tenantId) {
    throw new TenantRuntimeError('manifest-invalid', `租户目录 ${dir} 的 tenant.json 中 id 与目录名不一致`)
  }
  const patchPath = join(dir, 'cordis.patch.yml')
  if (!existsSync(patchPath)) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenantId} 缺少 ${patchPath}`)
  }
  let parsed: unknown
  try { parsed = parseEntryYaml(readFileSync(patchPath, 'utf8')) } catch (_error) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenantId} 的 ${patchPath} 无法解析`)
  }
  if (containsExpression(parsed)) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenantId} 的 ${patchPath} 不支持 !!js 表达式，请把固定配置写入 tenant.json`)
  }
  if (parsed === undefined) parsed = []
  if (!Array.isArray(parsed)) {
    throw new TenantRuntimeError('patch-invalid', `租户 ${tenantId} 的 ${patchPath} 顶层必须是数组`)
  }
  const actions: TenantAction[] = []
  const inserted = new Set<string>()
  for (const patch of parsed) {
    if (!isRecord(patch)) throw new TenantRuntimeError('patch-invalid', `租户 ${tenantId} 的 ${patchPath} 条目必须是对象`)
    if ('insert' in patch) {
      const extra = Object.keys(patch).filter(key => key !== 'insert')
      if (extra.length) throw new TenantRuntimeError('patch-invalid', `租户 ${tenantId} 的 insert 补丁不能同时包含 ${extra.join('、')}`)
      if (!Array.isArray(patch.insert)) throw new TenantRuntimeError('patch-invalid', `租户 ${tenantId} 的 insert 必须是条目数组`)
      for (const entry of patch.insert) {
        const options = parseInserted(entry, tenantId)
        if (inserted.has(options.id)) throw new TenantRuntimeError('patch-invalid', `租户 ${tenantId} 重复插入条目 ${options.id}`)
        inserted.add(options.id)
        if (manifest.entries !== undefined && !manifest.entries.includes(options.id)) continue
        actions.push({ kind: 'insert', options })
      }
      continue
    }
    const { id, ...rest } = patch
    actions.push(parseOverride(id, rest, tenantId))
  }
  if (manifest.entries !== undefined) {
    const missing = manifest.entries.filter(id => !inserted.has(id))
    if (missing.length) {
      throw new TenantRuntimeError('manifest-invalid', `租户 ${tenantId} 的 tenant.json 中 entries 指名了不存在的条目：${missing.join('、')}`)
    }
  }
  return {
    tenant: tenantId,
    ...(manifest.name === undefined ? {} : { name: manifest.name }),
    actions,
  }
}

/** 把加载器选项还原成 update 可接受的部分；未覆盖过的键用 null 删除。 */
function restoreChanges(before: EntryOptions): TenantEntryPatch {
  const config: unknown = before.config
  return { disabled: before.disabled ?? null, config: config ?? null }
}

/** 一次挂载留下的回滚记录。 */
type MountStep =
  | { readonly kind: 'create'; readonly id: string }
  | { readonly kind: 'update'; readonly id: string; readonly before: EntryOptions }

/** 租户挂载器：同一时间只挂载一个租户，失败回滚到调用前状态。 */
export interface TenantMounter {
  mount(plan: TenantPlan): Promise<readonly string[]>
  unmount(): Promise<void>
  active(): string | undefined
}

/**
 * 创建租户挂载器。
 * @param loader - 插件加载器操作。
 * @returns 可串行挂载、释放的挂载器。
 */
export function createTenantMounter(loader: TenantLoader): TenantMounter {
  let current: { tenant: string; steps: MountStep[] } | undefined
  let queue: Promise<unknown> = Promise.resolve()

  function serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task)
    queue = run.then(() => undefined, () => undefined)
    return run
  }

  async function rollback(steps: readonly MountStep[]): Promise<void> {
    for (const step of [...steps].reverse()) {
      try {
        if (step.kind === 'create') loader.remove(step.id)
        else await loader.update(step.id, restoreChanges(step.before))
      } catch (_rollbackError) {
        /* 回滚尽力而为，原始错误更重要。 */
      }
    }
  }

  async function unmountNow(): Promise<void> {
    const previous = current
    current = undefined
    if (previous === undefined) return
    const failures: unknown[] = []
    for (const step of [...previous.steps].reverse()) {
      try {
        if (step.kind === 'create') loader.remove(step.id)
        else await loader.update(step.id, restoreChanges(step.before))
      } catch (error) {
        failures.push(error)
      }
    }
    if (failures.length === 1) throw failures[0]
    if (failures.length > 1) throw new AggregateError(failures, `租户 ${previous.tenant} 释放失败`)
  }

  return {
    mount(plan) {
      return serialize(async () => {
        if (current?.tenant === plan.tenant) return current.steps.flatMap(step => step.kind === 'create' ? [step.id] : [])
        if (current !== undefined) await unmountNow()
        const steps: MountStep[] = []
        const created: string[] = []
        try {
          for (const action of plan.actions) {
            if (action.kind === 'insert') {
              const { id } = action.options
              if (loader.has(id)) {
                throw new TenantRuntimeError('entry-conflict', `租户 ${plan.tenant} 的条目 ${id} 已被其他插件占用`)
              }
              await loader.create(action.options)
              steps.push({ kind: 'create', id })
              created.push(id)
            } else {
              if (!loader.has(action.id)) {
                throw new TenantRuntimeError('entry-missing', `租户 ${plan.tenant} 指名了不存在的条目 ${action.id}`)
              }
              const before = loader.snapshot(action.id)
              if (before === undefined) {
                throw new TenantRuntimeError('entry-missing', `租户 ${plan.tenant} 无法读取条目 ${action.id} 的当前配置`)
              }
              await loader.update(action.id, action.changes)
              steps.push({ kind: 'update', id: action.id, before })
            }
          }
        } catch (error) {
          await rollback(steps)
          if (error instanceof TenantRuntimeError) throw error
          throw new TenantRuntimeError('mount-failed', `租户 ${plan.tenant} 挂载失败：${error instanceof Error ? error.message : String(error)}`)
        }
        current = { tenant: plan.tenant, steps }
        return created
      })
    },
    unmount() {
      return serialize(unmountNow)
    },
    active: () => current?.tenant,
  }
}

/** 把宿主的 ctx.loader 适配为挂载器操作。 */
function loaderOf(ctx: Context): TenantLoader {
  const loader = ctx.get('loader')
  if (loader === undefined) {
    throw new TenantRuntimeError('loader-unavailable', '宿主没有提供插件加载器，无法挂载租户插件')
  }
  return {
    has: id => loader.store[id] !== undefined,
    snapshot: (id) => {
      const entry = loader.store[id]
      return entry === undefined ? undefined : structuredClone(entry.options)
    },
    create: async options => await loader.create(options),
    update: async (id, changes) => { await loader.update(id, changes) },
    remove: (id) => { loader.remove(id) },
  }
}

/** 租户运行时路由前缀。 */
export const TENANT_RUNTIME_ROUTE = '/yuanshu-tenant'

/** 供测试与其他宿主模块调用的租户运行时句柄。 */
export interface TenantRuntimeHandle {
  activate(tenant: string, authorization: string, signal?: AbortSignal): Promise<readonly string[]>
  deactivate(): Promise<void>
  active(): string | undefined
}

/** 租户运行时选项。 */
export interface TenantRuntimeOptions {
  /** 元枢业务 API 前缀，用于校验员工与租户。 */
  readonly api: string
  /** 存放各租户目录的根目录。 */
  readonly tenantsDir: string
  /** 可选的加载器替身，缺省使用 ctx.loader。 */
  readonly loader?: TenantLoader
}

function statusOf(error: TenantRuntimeError): number {
  switch (error.code) {
    case 'directory-missing': return 404
    case 'manifest-invalid':
    case 'patch-invalid': return 422
    case 'entry-conflict':
    case 'entry-missing': return 409
    case 'mount-failed':
    case 'loader-unavailable': return 500
  }
}

/**
 * 注册租户运行时路由，并在登录后按租户目录挂载插件。
 * @param ctx - 含 webServer 的宿主上下文。
 * @param options - API 地址、租户目录与可选加载器。
 * @returns 可直接调用的激活、释放与状态查询句柄。
 */
export function registerTenantRuntime(ctx: Context, options: TenantRuntimeOptions): TenantRuntimeHandle {
  const mounter = createTenantMounter(options.loader ?? loaderOf(ctx))
  const api = options.api.replace(/\/+$/u, '')
  const runtime: TenantRuntimeHandle = {
    async activate(tenant, authorization, signal) {
      const effective = signal ?? AbortSignal.timeout(15_000)
      await verifyTenant(api, authorization, tenant, effective)
      const plan = readTenantPlan(options.tenantsDir, tenant)
      signal?.throwIfAborted()
      return await mounter.mount(plan)
    },
    deactivate: () => mounter.unmount(),
    active: () => mounter.active(),
  }
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: TENANT_RUNTIME_ROUTE,
    auth: 'required',
    async handler(req, res) {
      const send = (status: number, body: unknown) => {
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(body))
      }
      const url = new URL(req.url ?? '/', 'http://localhost')
      const action = url.pathname.slice(TENANT_RUNTIME_ROUTE.length)
      if (action === '/state') {
        if (req.method !== 'GET') { send(405, { error: { code: 'method-not-allowed', message: '只支持 GET' } }); return }
        send(200, { data: { tenant: runtime.active() ?? null } })
        return
      }
      if (action !== '/activate' && action !== '/deactivate') {
        send(404, { error: { code: 'not-found', message: `未知的租户接口 ${url.pathname}` } })
        return
      }
      if (req.method !== 'POST') { send(405, { error: { code: 'method-not-allowed', message: '只支持 POST' } }); return }
      const { authorization, origin, host } = req.headers
      if (req.headers['sec-fetch-site'] !== 'same-origin' ||
        (origin !== undefined && origin !== `http://${host}` && origin !== `https://${host}`)) {
        send(403, { error: { code: 'cross-origin', message: '只接受同源请求' } })
        return
      }
      if (action === '/deactivate') {
        try {
          await runtime.deactivate()
          send(200, { data: { tenant: null } })
        } catch (error) {
          ctx.logger.warn('租户释放失败：%s', error instanceof Error ? error.message : String(error))
          send(500, { error: { code: 'release-failed', message: '租户插件释放失败，请重启工作台' } })
        }
        return
      }
      const tenant = req.headers['x-active-tenant']
      if (typeof authorization !== 'string' || !/^Bearer [^\s]+$/u.test(authorization) ||
        typeof tenant !== 'string' || !TENANT_ID.test(tenant)) {
        send(401, { error: { code: 'unauthorized', message: '需要有效的登录令牌与租户标识' } })
        return
      }
      const lifetime = new AbortController()
      const close = () => { lifetime.abort() }
      res.once('close', close)
      try {
        const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(15_000)])
        const entries = await runtime.activate(tenant, authorization, signal)
        if (res.destroyed) return
        send(200, { data: { tenant, entries } })
      } catch (error) {
        if (res.destroyed) return
        if (error instanceof TenantSessionExpired) { send(401, { error: { code: 'session-expired', message: '登录已过期，请重新登录' } }); return }
        if (error instanceof TenantMismatch) { send(403, { error: { code: 'tenant-mismatch', message: '登录账号不属于该租户' } }); return }
        if (error instanceof TenantIdentityUnavailable && error.upstream === 403) {
          send(403, { error: { code: 'forbidden', message: '当前账号无权访问该租户' } })
          return
        }
        if (error instanceof TenantRuntimeError) {
          ctx.logger.warn('租户插件挂载失败：%s', error.message)
          send(statusOf(error), { error: { code: error.code, message: error.message } })
          return
        }
        ctx.logger.warn('租户插件挂载失败：%s', error instanceof Error ? error.message : String(error))
        send(502, { error: { code: 'upstream-unavailable', message: '暂时无法确认租户身份，请稍后重试' } })
      } finally { res.off('close', close) }
    },
  }), 'yuanshu: tenant runtime')
  return runtime
}
