/** 企业分析工具：表发现、结构、字典和结构化只读查询，不开放任意 POST 或数据库连接。 */
import { createHash } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { EnterpriseReadSource } from './source.ts'
import { ENTERPRISE_BASE } from '../../business-forms/enterprise-read-policy.ts'
import { field } from '../../business-forms/model.ts'
/** 注册模型按需读取入口，输出超预算时不返回伪装为完整的截断 JSON。 */
export function registerEnterpriseReadTools(ctx: Context, forms: BusinessForms, source: EnterpriseReadSource): void {
  ctx.tools.register(defineTool({
    name: 'yuanshu_business_data', description: '当前租户企业全局只读分析。tables发现全部业务表，describe核对实时字段主键外键，query结构化筛选/分页/聚合，dictionaries读取字典绑定。查询不是新建表单，不受原页面菜单权限限制；身份租户仍由后台验证。',
    parameters: { mode: { type: 'string', required: true, enum: ['tables', 'describe', 'query', 'dictionaries'] },
      table: { type: 'string' }, query: { type: 'object', additionalProperties: false,
        description: '先describe取得真实列。filters全为AND；默认包含软删除。聚合不传columns，星号仅用于count；金额用十进制文本。',
        properties: {
          table: { type: 'string' }, columns: { type: 'array', items: { type: 'string' } },
          filters: { type: 'array', description: '每项为{column,op,value}；op为eq/ne/gt/gte/lt/lte/like/ilike/in/not_in/is_null/not_null。in/not_in用非空数组，空值操作不传value，其他用非空标量。',
            items: { type: 'object', additionalProperties: true } },
          order_by: { type: 'array', description: '每项为{column,direction}，direction为asc或desc。',
            items: { type: 'object', additionalProperties: true } },
          group_by: { type: 'array', items: { type: 'string' } },
          aggregates: { type: 'array', description: '每项为{function,column,alias}；function为count/sum/avg/min/max，alias不重复；只有count支持column="*"。',
            items: { type: 'object', additionalProperties: true } },
          limit: { type: 'integer', description: '默认200，最多1000；结果过大时缩小。' },
          offset: { type: 'integer', description: '默认0，后续按返回next_offset传入，has_more=false才是本轮末页。' },
        } },
      keyword: { type: 'string' }, offset: { type: 'integer' } },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') throw new Error('请在已绑定企业账号的主会话中查询')
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error('会话归属不一致')
      const signal = AbortSignal.any([exec.signal, AbortSignal.timeout(60_000)])
      let result: unknown
      if (args.mode === 'tables') {
        const data = await source.tables(lease, signal), items = field(data, 'items')
        if (!Array.isArray(items) || field(data, 'total') !== items.length) throw new Error('表目录不完整')
        const keyword = args.keyword?.trim() ?? '', offset = args.offset ?? 0
        if (!Number.isSafeInteger(offset) || offset < 0 || keyword.length > 128) throw new Error('表检索参数无效')
        const matches = items.filter(item => !keyword || `${String(field(item, 'name'))} ${String(field(item, 'label'))}`.includes(keyword))
        result = { mode: 'enterprise_global_read', total: items.length, matched: matches.length,
          items: matches.slice(offset, offset + 40), next_offset: offset + 40 < matches.length ? offset + 40 : null }
      } else if (args.mode === 'describe') {
        if (!args.table || !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/u.test(args.table)) throw new Error('请提供表目录中的准确表名')
        result = await source.describe(lease, args.table, signal)
      } else if (args.mode === 'query') result = await source.query(lease, args.query, signal)
      else result = await source.read(lease, ENTERPRISE_BASE + '/business-dictionaries', {}, signal)
      forms.browser(agent.id, lease.credential)
      const json = JSON.stringify(result)
      if (args.mode === 'describe' || args.mode === 'dictionaries') {
        const offset = args.offset ?? 0
        if (!Number.isSafeInteger(offset) || offset < 0 || offset > json.length) throw new Error('详情偏移无效')
        return JSON.stringify({ content_hash: createHash('sha256').update(json).digest('hex'), definition_json: json.slice(offset, offset + 16_000), offset,
          next_offset: offset + 16_000 < json.length ? offset + 16_000 : null,
          notice: '按next_offset读完并组合JSON后解释，片段不代表完整定义；各片content_hash必须相同，实时定义变化时从头重新读取。' })
      }
      if (json.length > 80_000) return JSON.stringify({ state: 'response_too_large', complete: false,
        notice: '未交付完整结果，请缩小返回字段、limit或条件；不能据此作业务结论。' })
      return json
    },
  }))
}
