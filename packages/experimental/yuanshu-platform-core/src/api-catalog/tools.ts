/** 对话工具：在只读接口目录中检索，并以当前员工身份实时查询后台数据。 */
import { enterpriseRead } from '../business-forms/enterprise-read-policy.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { createSwaggerLookup } from '../plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import type { EmployeeAccessStore } from '../employee-access.ts'
import { checkActionAccess } from '../plugins/yuanshu-equipment-intake/action-access.ts'
import { DEFAULT_QUERY_LIMIT, MAX_QUERY_LIMIT } from './model.ts'
import { registerApiDescribe } from './describe.ts'
import { ApiQueryError, queryApi } from './query.ts'
import type { BusinessForms } from '../plugins/yuanshu-business-forms/index.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from '../host-locale.ts'

function apiQueryTools(scope: Context, forms: BusinessForms, api: string,
  lookup: ReturnType<typeof createSwaggerLookup>, access: EmployeeAccessStore | undefined, language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  const output = { schema: { type: 'string' as const }, render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }] }
  return [
    defineTool({
      name: 'yuanshu_api_search',
      description: t(
        '在公司只读接口目录中检索可查询的数据。先检索接口摘要，再用 yuanshu_api_describe 按需读取参数与返回结构，最后用 yuanshu_api_query 查询。'
          + 'query 用员工说的业务词，例如「客户」「供应商」「项目质量异常」；没有命中就如实说明无法查询，不要编造数据。',
        'Search queryable data in the company read-only API catalog. Search API summaries first, then use yuanshu_api_describe to read parameters and response structure as needed, and finally query with yuanshu_api_query. '
          + 'Use business terms from the employee as query, such as "customer", "supplier", or "project quality issue"; if nothing matches, state honestly that the data cannot be queried and do not fabricate data.'),
      parameters: {
        query: { type: 'string', required: true, description: t('要查什么，用业务词描述，例如「客户」「供应商」「质量记录」。',
          'What to query, described with business terms, for example "customer", "supplier", or "quality record".') },
        tag: { type: 'string', description: t('模块名，用于按业务模块收窄；通常省略。', 'Module name to narrow by business module; usually omit.') },
        limit: { type: 'number', description: t('返回条目数，默认 8，最多 20。', 'Number of entries to return, default 8, maximum 20.') },
        offset: { type: 'integer', description: t('从零开始的目录偏移，用于继续读取。', 'Zero-based catalog offset for continuing to read.') },
      },
      output,
      async execute(args, exec) {
        const lang = hostLanguage(scope)
        const agent = assertMainSession(exec.agent, lang)
        const lease = forms.require(agent.id)
        if (lease.session !== agent.session) {
          throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
        }
        const catalog = await lookup.reads()
        if (!catalog) throw new Error(localized(lang, '实时接口目录暂不可用，请稍后重试', 'The live API catalog is temporarily unavailable; try again later'))
        const entries = await lookup.searchReads(args.query, {
          ...(args.tag === undefined ? {} : { tag: args.tag }),
          ...(args.limit === undefined ? {} : { limit: args.limit }),
          ...(args.offset === undefined ? {} : { offset: args.offset }),
        })
        if (!entries) throw new Error(localized(lang, '实时接口目录暂不可用，请稍后重试', 'The live API catalog is temporarily unavailable; try again later'))
        const payload = entries.length === 0
          ? { count: 0, hits: [], hint: localized(lang,
            '目录中没有匹配的只读查询接口。请如实告知员工当前无法查询这类数据，不要猜测或编造结果。',
            'No matching read-only query API in the catalog. Honestly tell the employee this data cannot be queried now; do not guess or fabricate results.') }
          : { count: entries.length, hits: entries.map(entry => ({ path: entry.path, summary: entry.summary, tag: entry.tag,
            operation_id: catalog.find(item => item.path === entry.path)?.operationId,
            required_params: entry.params.filter(param => param.required).map(param => param.name) })) }
        const permissions = await Promise.all(entries.map(async entry => ({ path: entry.path,
          permission_state: enterpriseRead(entry.path) ? 'authenticated_tenant_read' : await checkActionAccess(forms, lease, access,
            catalog.find(item => item.path === entry.path)?.permission) })))
        const size = Math.min(20, Math.max(1, args.limit ?? 8)), offset = Math.max(0, args.offset ?? 0)
        return JSON.stringify({ ...payload, source: 'live-openapi', offset,
          next_offset: entries.length === size ? offset + size : null, permissions })
      },
    }),

    defineTool({
      name: 'yuanshu_api_query',
      description: t(
        '按目录中的接口路径实时查询当前员工可见的数据，自动使用本人身份与当前租户。'
          + 'path 必须来自 yuanshu_api_search 的结果；参数只能用目录声明的名称。返回结果已按条数裁剪。',
        'Query data visible to the current employee in real time by an API path from the catalog, automatically using the employee\'s identity and current tenant. '
          + 'path must come from a yuanshu_api_search result; parameters may only use names declared in the catalog. Results are truncated by count.'),
      parameters: {
        path: { type: 'string', required: true, description: t('接口路径，原样使用 yuanshu_api_search 返回的 path。',
          'API path; use the path returned by yuanshu_api_search verbatim.') },
        params: {
          type: 'object',
          additionalProperties: true,
          description: t('查询参数，键名来自目录中该接口的 params；路径参数和必填参数必须提供，没有参数时省略。',
            'Query parameters whose keys come from the API params in the catalog; path parameters and required parameters must be provided; omit when there are none.'),
        },
        limit: { type: 'number', description: t('返回记录数，默认 20，最多 50。', 'Number of records to return, default 20, maximum 50.') },
      },
      output,
      async execute(args, exec) {
        const lang = hostLanguage(scope)
        const agent = assertMainSession(exec.agent, lang)
        const catalog = await lookup.reads()
        if (!catalog) throw new Error(localized(lang, '实时接口目录暂不可用，请稍后重试', 'The live API catalog is temporarily unavailable; try again later'))
        const entry = catalog.find(item => item.path === args.path)
        if (entry === undefined) {
          throw new Error(localized(lang, '该路径不在只读查询目录中，请先调用 yuanshu_api_search 找到准确路径',
            'This path is not in the read-only query catalog; call yuanshu_api_search first to find the exact path'))
        }
        const lease = forms.require(agent.id)
        if (lease.session !== agent.session) {
          throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
        }
        if (!enterpriseRead(entry.path) && await checkActionAccess(forms, lease, access, entry.permission) !== 'permission_granted') {
          throw new Error(localized(lang, '当前读取动作权限被拒绝或无法核实，未执行查询',
            'Permission for the current read action was denied or could not be verified; no query was executed'))
        }
        const limit = Math.min(Math.max(args.limit ?? DEFAULT_QUERY_LIMIT, 1), MAX_QUERY_LIMIT)
        const params = toParamRecord(args.params, lang)
        const started = Date.now()
        try {
          const text = await queryApi({
            api,
            entry,
            params,
            limit,
            credential: { authorization: lease.credential.authorization, tenant: lease.credential.tenant },
            signal: exec.signal,
            language: lang,
          })
          scope.logger.info(`yuanshu: api query ${entry.path} ok ${Date.now() - started}ms`)
          return text
        } catch (error) {
          scope.logger.warn(`yuanshu: api query ${entry.path} failed ${Date.now() - started}ms`)
          if (error instanceof ApiQueryError) throw new Error(error.message)
          throw new Error(localized(lang, '查询失败，请稍后再试', 'Query failed; try again later'))
        }
      },
    }),
  ]
}

/**
 * 注册只读查询工具；模型只能看到目录与裁剪后的结果，拿不到令牌。语言切换时重新注册工具描述。
 * @param ctx - 插件上下文。
 * @param forms - 已校验账号租约的表单运行时，用于取得当前员工凭证。
 * @param api - 后台业务服务地址。
 * @param lookup - Swagger 只读目录查询。
 * @param access - 员工权限存储。
 */
export function registerApiQueryTools(ctx: Context, forms: BusinessForms, api: string,
  lookup: ReturnType<typeof createSwaggerLookup>, access?: EmployeeAccessStore): void {
  registerApiDescribe(ctx, forms, lookup, access)
  registerLocalizedTools(ctx, language => apiQueryTools(ctx, forms, api, lookup, access, language).map(tool => ctx.tools.register(tool)))
}

/**
 * 只允许主会话调用；子代理没有经过核实的员工账号租约。
 * @param agent - 当前执行会话。
 * @param language - 当前 Host 语言。
 * @returns 当前会话。
 */
function assertMainSession(agent: Agent | undefined, language: HostLanguage): Agent {
  if (!agent || agent.session.header.origin === 'subagent') {
    throw new Error(localized(language, '请在员工对话中使用企业数据查询', 'Use enterprise data queries in an employee conversation'))
  }
  return agent
}

/**
 * 把模型传来的参数对象转成字符串键值，数组用逗号分隔。
 * @param value - 模型提供的参数对象。
 * @param language - 当前 Host 语言。
 * @returns 参数键值。
 */
function toParamRecord(value: unknown, language: HostLanguage): Record<string, string> {
  if (value === undefined) return {}
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(localized(language, 'params 必须是参数对象', 'params must be a parameter object'))
  }
  const record: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw === 'string') record[key] = raw
    else if (typeof raw === 'number' || typeof raw === 'boolean') record[key] = String(raw)
    else if (Array.isArray(raw) && raw.every(item => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean')) {
      record[key] = raw.map(item => String(item)).join(',')
    } else {
      throw new Error(localized(language, `参数 ${key} 的值需要是字符串、数字或布尔值`, `Parameter ${key} must be a string, number, or boolean`))
    }
  }
  return record
}
