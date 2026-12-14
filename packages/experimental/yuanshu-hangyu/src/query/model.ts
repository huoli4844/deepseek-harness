/** 航宇查询目录类型；仅承载 OpenAPI 字段，不依赖工具注册或网络。 */
export type JsonObject = Record<string, unknown>

/** 从实时 OpenAPI 编译的 GET 参数。 */
export interface QueryParameter {
  readonly name: string
  readonly location: 'path' | 'query'
  readonly required: boolean
  readonly description: string
  readonly schema: JsonObject
}

/** 服务端明确允许对话查询的接口。 */
export interface QueryEntry {
  readonly path: string
  readonly operationId: string
  readonly summary: string
  readonly description: string
  readonly tags: readonly string[]
  readonly parameters: readonly QueryParameter[]
  readonly operation: JsonObject
}

/** 单次目录查询结果；没有跨请求缓存。 */
export interface QueryCatalog {
  readonly entries: readonly QueryEntry[]
  readonly components: JsonObject
}
