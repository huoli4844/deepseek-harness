/** 将当前 MCP 与 OpenAPI 目录投影为只读列表和定义；不调用业务动作。 */
import type { McpCatalogTool } from '@deepseek-ai/dsh-mcp-manager'

const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'] as const

interface ApiOperation {
  readonly path: string
  readonly method: string
  readonly operationId: string
  readonly summary: string
  readonly tag: string
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function label(value: unknown): string { return typeof value === 'string' ? value : '' }

function array(value: unknown): readonly unknown[] { return Array.isArray(value) ? value as readonly unknown[] : [] }

/** 从线上契约提取可搜索的接口列表。 */
export function apiOperations(doc: unknown): readonly ApiOperation[] {
  const paths = record(record(doc)?.paths)
  if (!paths) return []
  const output: ApiOperation[] = []
  for (const [path, entry] of Object.entries(paths)) {
    const operations = record(entry)
    if (!operations) continue
    for (const method of methods) {
      const operation = record(operations[method])
      if (!operation) continue
      const tags = Array.isArray(operation.tags) ? operation.tags : []
      output.push({ path, method: method.toUpperCase(), operationId: label(operation.operationId),
        summary: label(operation.summary), tag: label(tags[0]) })
    }
  }
  return output
}

/** 从同一份契约取单个接口定义及其本地 Schema 引用。 */
export function apiDefinition(doc: unknown, path: string, method: string): Record<string, unknown> | undefined {
  const root = record(doc), paths = record(root?.paths), pathItem = record(paths?.[path])
  const operation = record(pathItem?.[method.toLowerCase()])
  if (!operation || !methods.includes(method.toLowerCase() as typeof methods[number])) return undefined
  const sourceSchemas = record(record(root?.components)?.schemas) ?? {}
  const schemas: Record<string, unknown> = {}
  const visited = new Set<string>()
  function visit(value: unknown, depth: number): void {
    if (depth > 12 || visited.size > 80) return
    if (Array.isArray(value)) { array(value).forEach((item) => { visit(item, depth + 1) }); return }
    const item = record(value)
    if (!item) return
    const ref = label(item.$ref)
    const key = /^#\/components\/schemas\/([^/]+)$/u.exec(ref)?.[1]
    if (key && !visited.has(key) && key in sourceSchemas) {
      visited.add(key)
      schemas[key] = sourceSchemas[key]
      visit(sourceSchemas[key], depth + 1)
    }
    Object.values(item).forEach((child) => { visit(child, depth + 1) })
  }
  visit(pathItem?.parameters, 0)
  visit(operation, 0)
  return { method: method.toUpperCase(), path, summary: operation.summary, description: operation.description,
    tags: operation.tags, operationId: operation.operationId,
    parameters: [...array(pathItem?.parameters), ...array(operation.parameters)], requestBody: operation.requestBody,
    responses: operation.responses, security: operation.security, a2ui: operation['x-a2ui'],
    dictionaryFields: operation['x-dict-fields'], schemas }
}

/** MCP 当前工具定义的受控投影。 */
export function mcpDefinition(tool: McpCatalogTool): Record<string, unknown> {
  return { name: tool.name, description: tool.description ?? '', inputSchema: tool.inputSchema,
    ...(tool.outputSchema === undefined ? {} : { outputSchema: tool.outputSchema }) }
}
