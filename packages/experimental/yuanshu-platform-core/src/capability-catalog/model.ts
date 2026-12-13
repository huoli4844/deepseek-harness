/** 本地能力库模型：仅保存当前目录定义，不含账号令牌、权限快照或业务数据，不依赖框架。 */

/** 来源和同步元数据；时间为 Unix 毫秒，空验证器表示服务未提供条件请求支持。 */
export interface CatalogSnapshot {
  readonly checkedAt: number
  readonly etag: string | null
  readonly modified: string | null
  readonly document: unknown
}
/** 轻量检索行；详情单独读取，不自动传入模型上下文。 */
export interface CapabilityEntry {
  readonly key: string
  readonly kind: 'rest' | 'mcp'
  readonly name: string
  readonly method: string
  readonly path: string
  readonly summary: string
  readonly tag: string
  readonly permission: string | null
  readonly detail: unknown
}
/** 可注入持久化边界，测试不写入真实用户目录。 */
export interface CatalogPersistence {
  health(): CatalogDatabaseHealth
  read(source: string): CatalogSnapshot | undefined
  touch(source: string, checkedAt: number): void
  replace(source: string, snapshot: CatalogSnapshot, entries: readonly CapabilityEntry[]): void
  detail(source: string, key: string): unknown
  entries(source: string, query: string, method?: string, anyTerm?: boolean): readonly CapabilityEntry[]
}

/** 同一宿主能力库连接的实际读库结果，不包含文件路径或内部异常。 */
export interface CatalogDatabaseHealth {
  readonly connected: boolean
  readonly schemaVersion: number | null
}
