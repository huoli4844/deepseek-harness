/** MCP 目录按需检索工具：核对会话与连接身份后读取最新本地定义，不注册或替代远端工具执行。 */
import type { Context } from '@deepseek-ai/cordis'
import { mcpBusinessData } from './business-result.ts'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms } from '../plugins/yuanshu-business-forms/index.ts'
import { field } from '../business-forms/model.ts'
import { CapabilityCatalogStore } from './store.ts'
import { McpCapabilities } from '../mcp-capabilities.ts'
import { mcpCapabilityEntries } from './projection.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from '../host-locale.ts'

function mcpCatalogTools(scope: Context, forms: BusinessForms, server: string, api: string,
  store: CapabilityCatalogStore, refreshes: Map<string, McpCapabilities>, lifetime: AbortSignal,
  language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  const output = { schema: { type: 'string' as const }, render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }] }
  return [false, true].map(describe => defineTool({
    name: describe ? 'yuanshu_mcp_describe' : 'yuanshu_mcp_search',
    description: describe
      ? t('按工具名称读取当前已授权 MCP 工具的输入输出定义，按 next_offset 读完详情。只查定义，不执行。',
        'Read the input/output definition of a currently authorized MCP tool by tool name; read the detail following next_offset. Only queries definitions and does not execute.')
      : t('按业务词检索当前元枢 MCP 能力摘要；选中后用 yuanshu_mcp_describe 读定义，实际调用仍走已授权 MCP 工具。',
        'Search summaries of current YuanShu MCP capabilities by business term; after selecting one, read its definition with yuanshu_mcp_describe; actual calls still use authorized MCP tools.'),
    parameters: {
      query: { type: 'string', required: true,
        description: describe ? t('准确工具名称。', 'Exact tool name.') : t('业务关键词。', 'Business keyword.') },
      offset: { type: 'integer' },
    },
    output,
    async execute(args, exec) {
      const lang = hostLanguage(scope)
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') {
        throw new Error(localized(lang, '需要已绑定企业账号的主会话', 'The main session bound to an enterprise account is required'))
      }
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error(localized(lang, '会话归属不一致', 'Session ownership mismatch'))
      const signal = AbortSignal.any([exec.signal, lifetime, AbortSignal.timeout(30_000)])
      const result = await scope.mcpManager.projectionReader(server)('workbench_profile', signal)
      const profile = mcpBusinessData(result)
      if (field(profile, 'user_id') !== lease.identity.user || String(field(profile, 'tenant_id')) !== String(lease.identity.tenant)) {
        throw new Error(localized(lang, '当前 MCP 连接身份与会话不一致', 'The current MCP connection identity does not match the session'))
      }
      const source = `mcp:${api.replace(/\/+$/u, '')}:${server}:${lease.identity.tenant}:${lease.identity.user}`
      const snapshot = store.read(source)
      if (!snapshot || snapshot.checkedAt > Date.now() || Date.now() - snapshot.checkedAt >= 300_000) {
        let refresh = refreshes.get(source)
        if (!refresh) { refresh = new McpCapabilities(); refreshes.set(source, refresh) }
        const listing = await refresh.read(async () => {
          const names = await scope.mcpManager.refreshCatalog(server)
          signal.throwIfAborted()
          store.replace(source, { checkedAt: Date.now(), document: null, etag: null, modified: null },
            mcpCapabilityEntries(scope.mcpManager.catalogTools(server)))
          return { toolNames: names, truncated: false }
        })
        if (!listing) {
          throw new Error(localized(lang, '当前 MCP 能力目录刷新失败，请稍后重试', 'The current MCP capability catalog failed to refresh; try again later'))
        }
      }
      forms.browser(agent.id, lease.credential)
      signal.throwIfAborted()
      const query = args.query.trim()
      const offset = args.offset ?? 0
      if (query.length > 128 || !query || !Number.isSafeInteger(offset) || offset < 0) {
        throw new Error(localized(lang, '检索条件或偏移无效', 'Invalid search condition or offset'))
      }
      const entries = store.entries(source, describe ? '' : query)
      if (describe) {
        const entry = entries.find(item => item.name === query)
        if (!entry) return JSON.stringify({ state: 'not_found' })
        const text = JSON.stringify(store.detail(source, entry.key))
        if (offset > text.length) throw new Error(localized(lang, '详情偏移无效', 'Invalid detail offset'))
        return JSON.stringify({ name: entry.name, definition_json: text.slice(offset, offset + 12000), offset,
          next_offset: offset + 12000 < text.length ? offset + 12000 : null })
      }
      return JSON.stringify({ total: entries.length, offset, next_offset: offset + 8 < entries.length ? offset + 8 : null,
        hits: entries.slice(offset, offset + 8).map(entry => ({ name: entry.name, summary: entry.summary.slice(0, 300) })) })
    },
  }))
}

/** 为绑定员工会话提供 MCP 摘要和分页详情；当前连接未确认时不使用磁盘目录。 */
export function registerMcpCatalogTools(ctx: Context, forms: BusinessForms, server: string, api: string): void {
  ctx.inject(['mcpManager'], (scope) => {
    const store = new CapabilityCatalogStore()
    const lifetime = new AbortController()
    const refreshes = new Map<string, McpCapabilities>()
    scope.effect(() => () => { lifetime.abort(); refreshes.clear(); store.close() }, 'yuanshu: close MCP catalog tools')
    registerLocalizedTools(scope, language => mcpCatalogTools(scope, forms, server, api, store, refreshes, lifetime.signal, language)
      .map(tool => scope.tools.register(tool)))
  })
}
