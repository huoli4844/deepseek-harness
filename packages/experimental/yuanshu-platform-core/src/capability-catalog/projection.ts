/** 能力库投影：保留原始参数与返回结构，只提取可检索摘要，不访问网络或执行工具。 */
import { field } from '../business-forms/model.ts'
import { apiOperations } from '../integration-catalog-model.ts'
import type { CapabilityEntry } from './model.ts'

/** REST 主键采用方法与路径，避免 operationId 缺失或重复导致覆盖接口。 */
export function restCapabilityEntries(document: unknown): readonly CapabilityEntry[] {
  return apiOperations(document).map((operation) => {
    const pathItem = field(field(document, 'paths'), operation.path)
    const detail = field(pathItem, operation.method.toLowerCase())
    const declared = field(detail, 'x-yuanshu-workbench-permission') ?? field(field(detail, 'x-yuanshu-workbench-create'), 'permission')
    return { key: `${operation.method} ${operation.path}`, kind: 'rest', name: operation.operationId, ...operation,
      permission: typeof declared === 'string' ? declared : null, detail: { operation: detail, parameters: field(pathItem, 'parameters') ?? [] } }
  })
}
/** MCP 工具定义由当前已核实连接提供，来源由调用方按服务器、员工和租户隔离。 */
export function mcpCapabilityEntries(tools: readonly {
  readonly name: string
  readonly description?: string
  readonly inputSchema: unknown
  readonly outputSchema?: unknown
}[]): readonly CapabilityEntry[] {
  return tools.map(tool => ({ key: tool.name, kind: 'mcp', name: tool.name, method: '', path: '',
    summary: tool.description ?? '', tag: '', permission: null, detail: tool }))
}
