/** 流程引导只读工具：身份由宿主租约取得，模型不能提供令牌或执行地址；不注册写操作。 */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms, FormLease } from '../yuanshu-business-forms/index.ts'
import type { FlowGuideSource } from './source.ts'
import type { BusinessSuccess } from './model.ts'
import { array } from './viewmodel.ts'
import { field } from '../../business-forms/model.ts'

function text(value: unknown, max = 128): string {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > max || /[\p{Cc}]/u.test(value)) throw new Error('流程查询参数无效')
  return value.trim()
}
/** 注册一个按需检索入口，禁止把流程资料当作执行授权。 */
export function registerFlowGuideTools(ctx: Context, forms: BusinessForms, source: FlowGuideSource,
  latest: (lease: FormLease) => Promise<BusinessSuccess | undefined>,
  selected: (lease: FormLease, flowKey?: string) => Promise<string | undefined>): void {
  ctx.tools.register(defineTool({
    name: 'yuanshu_flow_guide', description: '只读业务流程引导。list搜索流程，flow读取节点关系，node核对输入产出和原查询能力，evidence按节点关联GET读取原业务证据，context查询具体单据证据，resume重新核对最近一次真实成功事项。候选步骤不代表可执行或缺失单据。',
    parameters: {
      mode: { type: 'string', required: true, enum: ['list', 'flow', 'node', 'context', 'resume', 'evidence'] },
      query: { type: 'string' }, flow_key: { type: 'string' }, node_key: { type: 'string' },
      path: { type: 'string' }, params: { type: 'object', additionalProperties: true },
      document_type: { type: 'string' }, document_id: { type: 'string' }, project_code: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') throw new Error('请在已绑定企业账号的主对话中使用流程引导')
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error('会话归属不一致')
      const signal = AbortSignal.any([exec.signal, AbortSignal.timeout(60_000)])
      const key = text(args.flow_key), node = text(args.node_key, 256)
      let result: unknown
      if (args.mode === 'list') result = await source.list(lease, text(args.query), signal)
      else if (args.mode === 'resume') {
        const event = await latest(lease)
        result = event ? await source.afterSuccess(lease, event, signal, undefined, await selected(lease)) : { state: 'unknown', reason: '当前对话没有可恢复的业务成功回执，请指定流程或单据。' }
      } else {
        if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/u.test(key)) throw new Error('请先检索并选择正式流程标识')
        if (args.mode === 'flow') {
          const data = await source.flow(lease, key, signal), catalog = field(data, 'catalog')
          const nodes = array(field(catalog, 'nodes')), groups = array(field(catalog, 'groups'))
          result = { flowKey: key, revision: field(catalog, 'revision'), title: field(catalog, 'title'),
            nodes: nodes.slice(0, 60).map(item => ({ key: field(item, 'key'), label: field(item, 'label'), caption: field(item, 'caption') })),
            groups: groups.slice(0, 12).map(item => ({ key: field(item, 'key'), label: field(item, 'label'),
              edges: array(field(item, 'edges')).slice(0, 30), truncated: array(field(item, 'edges')).length > 30 })),
            truncated: nodes.length > 60 || groups.length > 12, notice: '只读流程说明；进一步按节点读取，不据此断言单据状态或执行条件。' }
        } else if (args.mode === 'node') {
          if (!node) throw new Error('请选择流程内的准确节点')
          const { detail: data, queries, analysis } = await source.nodeWithEvidence(lease, key, node, signal)
          result = { flowKey: key, revision: field(data, 'revision'), node: field(data, 'node'),
            inputs: field(data, 'inputs'), outputs: field(data, 'outputs'), capabilities: field(data, 'capabilities'),
            queries, analysis, tableRelations: array(field(data, 'tableRelations')).slice(0, 40),
            relationsTruncated: array(field(data, 'tableRelations')).length > 40, executionNotice: field(data, 'executionNotice') }
        } else if (args.mode === 'evidence') {
          if (!node) throw new Error('请选择流程内的准确节点')
          result = await source.evidence(lease, key, node, text(args.path, 512), args.params, signal)
        } else {
          const type = text(args.document_type), id = text(args.document_id), project = text(args.project_code)
          if (project ? type || id : !type || !/^[1-9]\d*$/u.test(id)) throw new Error('请选择项目，或同时提供单据类型与准确主键；不能混用')
          result = await source.context(lease, key, project ? { project_code: project, depth: '1' }
            : { document_type: type, document_id: id, depth: '1' }, signal)
        }
      }
      forms.browser(agent.id, lease.credential)
      if (args.mode === 'flow' || args.mode === 'node' || args.mode === 'context' || args.mode === 'evidence') await selected(lease, key)
      const output = JSON.stringify(result)
      if (output.length > 40_000) return JSON.stringify({ state: 'unknown', truncated: true, reason: '资料超过本次读取预算，请缩小目标到具体流程环节或单据。' })
      return output
    },
  }))
}
