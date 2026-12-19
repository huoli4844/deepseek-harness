/**
 * 元枢宿主同源代理的短时响应缓存：按凭据与租户隔离，合并同键并发请求。
 *
 * 只缓存成功的 GET 响应；写操作通过 invalidateProxyCache() 清空缓存，
 * 避免不同用户、租户或写后读取之间共享陈旧数据。
 */
import { createHash } from 'node:crypto'

/** 可缓存的代理响应。 */
export interface ProxyCacheResponse {
  readonly status: number
  readonly headers: Readonly<Record<string, string>>
  readonly body: Uint8Array
}

interface CacheEntry {
  readonly value: ProxyCacheResponse
  readonly expiresAt: number
}

const MAX_ENTRIES = 300
const cache = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<ProxyCacheResponse>>()
let generation = 0

/** 测试环境关闭跨请求缓存，避免不同用例复用同一缓存状态。 */
function cacheEnabled(): boolean {
  return process.env.NODE_ENV !== 'test' && process.env.VITEST === undefined
}

/** 将凭据与租户转换为不含明文令牌的缓存分区键。 */
export function proxyCacheCredential(authorization: string, tenant: string | undefined): string {
  const digest = createHash('sha256').update(authorization).digest('base64url').slice(0, 16)
  return `${digest}|${tenant ?? ''}`
}

/** 构造带作用域前缀的缓存键，便于按类别失效。 */
export function makeProxyCacheKey(scope: string, target: string, authorization: string, tenant: string | undefined): string {
  return `${scope}|${proxyCacheCredential(authorization, tenant)}|${target}`
}

function store(key: string, value: ProxyCacheResponse, ttlMs: number, expectedGeneration: number): void {
  if (expectedGeneration !== generation || value.status < 200 || value.status >= 300) return
  cache.set(key, { value, expiresAt: Date.now() + ttlMs })
  if (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
}

/**
 * 读取命中且未过期的缓存响应。
 * @param key - makeProxyCacheKey 生成的缓存键。
 * @returns 命中时返回响应，否则返回 undefined。
 */
export function peekProxyCache(key: string): ProxyCacheResponse | undefined {
  if (!cacheEnabled()) return undefined
  const entry = cache.get(key)
  if (entry === undefined) return undefined
  if (entry.expiresAt > Date.now()) return entry.value
  cache.delete(key)
  return undefined
}

/** 写入一条成功的 GET 缓存响应。 */
export function storeProxyCache(key: string, value: ProxyCacheResponse, ttlMs: number): void {
  if (!cacheEnabled()) return
  store(key, value, ttlMs, generation)
}

/**
 * 读取缓存或执行加载函数，并合并同一缓存键的在途请求。
 * @param key - 缓存键。
 * @param ttlMs - 成功响应缓存时长。
 * @param load - 未命中时执行的加载函数。
 * @returns 代理响应。
 */
export async function cachedProxyResponse(
  key: string,
  ttlMs: number,
  load: () => Promise<ProxyCacheResponse>,
): Promise<ProxyCacheResponse> {
  if (!cacheEnabled() || ttlMs <= 0) return load()
  const hit = peekProxyCache(key)
  if (hit !== undefined) return hit
  const pending = inflight.get(key)
  if (pending !== undefined) return pending
  const expectedGeneration = generation
  const promise = load().then((value) => {
    store(key, value, ttlMs, expectedGeneration)
    return value
  }).finally(() => {
    if (inflight.get(key) === promise) inflight.delete(key)
  })
  inflight.set(key, promise)
  return promise
}

/** 清空全部代理缓存与在途请求记录，供写操作后失效使用。 */
export function invalidateProxyCache(): void {
  generation += 1
  cache.clear()
  inflight.clear()
}
