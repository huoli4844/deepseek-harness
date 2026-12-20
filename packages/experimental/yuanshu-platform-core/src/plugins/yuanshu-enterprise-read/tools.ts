/** 企业分析工具：表发现、结构、字典和结构化只读查询，不开放任意 POST 或数据库连接。 */
import { createHash } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { EnterpriseReadSource } from './source.ts'
import { ENTERPRISE_BASE } from '../../business-forms/enterprise-read-policy.ts'
import { field } from '../../business-forms/model.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from '../../host-locale.ts'

function enterpriseReadTool(scope: Context, forms: BusinessForms, source: EnterpriseReadSource, language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  return defineTool({
    name: 'yuanshu_business_data',
    description: t(
      '当前租户企业全局只读分析。tables发现全部业务表，describe核对实时字段主键外键，query结构化筛选/分页/聚合，dictionaries读取字典绑定。查询不是新建表单，不受原页面菜单权限限制；身份租户仍由后台验证。',
      'Enterprise-wide read-only analysis for the current tenant. tables discovers all business tables, describe verifies live fields, primary keys, and foreign keys, query runs structured filters/pagination/aggregation, and dictionaries reads dictionary bindings. Queries are not create forms and are not limited by legacy page menu permissions; identity and tenant are still verified by the backend.'),
    parameters: { mode: { type: 'string', required: true, enum: ['tables', 'describe', 'query', 'dictionaries'] },
      table: { type: 'string' }, query: { type: 'object', additionalProperties: false,
        description: t('先describe取得真实列。filters全为AND；默认包含软删除。聚合不传columns，星号仅用于count；金额用十进制文本。',
          'Call describe first to obtain real columns. filters are all AND; soft-deleted rows are included by default. Do not pass columns for aggregation; the star is only for count; use decimal text for amounts.'),
        properties: {
          table: { type: 'string' }, columns: { type: 'array', items: { type: 'string' } },
          filters: {
            type: 'array',
            description: t('每项为{column,op,value}；op为eq/ne/gt/gte/lt/lte/like/ilike/in/not_in/is_null/not_null。in/not_in用非空数组，空值操作不传value，其他用非空标量。',
              'Each item is {column,op,value}; op is eq/ne/gt/gte/lt/lte/like/ilike/in/not_in/is_null/not_null. in/not_in use a non-empty array, null operations omit value, and others use a non-empty scalar.'),
            items: { type: 'object', additionalProperties: true },
          },
          order_by: {
            type: 'array',
            description: t('每项为{column,direction}，direction为asc或desc。',
              'Each item is {column,direction}; direction is asc or desc.'),
            items: { type: 'object', additionalProperties: true },
          },
          group_by: { type: 'array', items: { type: 'string' } },
          aggregates: {
            type: 'array',
            description: t('每项为{function,column,alias}；function为count/sum/avg/min/max，alias不重复；只有count支持column="*"。',
              'Each item is {function,column,alias}; function is count/sum/avg/min/max and alias must be unique; only count supports column="*".'),
            items: { type: 'object', additionalProperties: true },
          },
          limit: { type: 'integer', description: t('默认200，最多1000；结果过大时缩小。',
            'Default 200, maximum 1000; reduce when the result is too large.') },
          offset: { type: 'integer', description: t('默认0，后续按返回next_offset传入，has_more=false才是本轮末页。',
            'Default 0; pass next_offset from the previous response; only has_more=false means the last page of this round.') },
        } },
      keyword: { type: 'string' }, offset: { type: 'integer' } },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      const lang = hostLanguage(scope)
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') {
        throw new Error(localized(lang, '请在已绑定企业账号的主会话中查询', 'Query in the main session bound to an enterprise account'))
      }
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error(localized(lang, '会话归属不一致', 'Session ownership mismatch'))
      const signal = AbortSignal.any([exec.signal, AbortSignal.timeout(60_000)])
      let result: unknown
      if (args.mode === 'tables') {
        const data = await source.tables(lease, signal, lang), items = field(data, 'items')
        if (!Array.isArray(items) || field(data, 'total') !== items.length) throw new Error(localized(lang, '表目录不完整', 'Table catalog is incomplete'))
        const keyword = args.keyword?.trim() ?? '', offset = args.offset ?? 0
        if (!Number.isSafeInteger(offset) || offset < 0 || keyword.length > 128) throw new Error(localized(lang, '表检索参数无效', 'Invalid table search parameters'))
        const matches = items.filter(item => !keyword || `${String(field(item, 'name'))} ${String(field(item, 'label'))}`.includes(keyword))
        result = { mode: 'enterprise_global_read', total: items.length, matched: matches.length,
          items: matches.slice(offset, offset + 40), next_offset: offset + 40 < matches.length ? offset + 40 : null }
      } else if (args.mode === 'describe') {
        if (!args.table || !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/u.test(args.table)) {
          throw new Error(localized(lang, '请提供表目录中的准确表名', 'Provide an exact table name from the table catalog'))
        }
        result = await source.describe(lease, args.table, signal, lang)
      } else if (args.mode === 'query') result = await source.query(lease, args.query, signal, lang)
      else result = await source.read(lease, ENTERPRISE_BASE + '/business-dictionaries', {}, signal, lang)
      forms.browser(agent.id, lease.credential)
      const json = JSON.stringify(result)
      if (args.mode === 'describe' || args.mode === 'dictionaries') {
        const offset = args.offset ?? 0
        if (!Number.isSafeInteger(offset) || offset < 0 || offset > json.length) throw new Error(localized(lang, '详情偏移无效', 'Invalid detail offset'))
        return JSON.stringify({ content_hash: createHash('sha256').update(json).digest('hex'), definition_json: json.slice(offset, offset + 16_000), offset,
          next_offset: offset + 16_000 < json.length ? offset + 16_000 : null,
          notice: localized(lang, '按next_offset读完并组合JSON后解释，片段不代表完整定义；各片content_hash必须相同，实时定义变化时从头重新读取。',
            'Read to the end following next_offset and interpret the combined JSON; a fragment is not the complete definition; all content_hash values must match, and re-read from the start if the live definition changes.') })
      }
      if (json.length > 80_000) return JSON.stringify({ state: 'response_too_large', complete: false,
        notice: localized(lang, '未交付完整结果，请缩小返回字段、limit或条件；不能据此作业务结论。',
          'The complete result was not delivered; narrow the returned fields, limit, or conditions; do not draw business conclusions from it.') })
      return json
    },
  })
}

/** 注册模型按需读取入口，输出超预算时不返回伪装为完整的截断 JSON；语言切换时重新注册。 */
export function registerEnterpriseReadTools(ctx: Context, forms: BusinessForms, source: EnterpriseReadSource): void {
  registerLocalizedTools(ctx, language => [ctx.tools.register(enterpriseReadTool(ctx, forms, source, language))])
}
