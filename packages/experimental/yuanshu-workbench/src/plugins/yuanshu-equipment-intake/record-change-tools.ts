/** 对话只打开指定记录的人工复核界面；不向模型暴露编辑和删除执行动作。 */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { createRecordChangeRegistry } from './record-change-registry.ts'

/** 注册单记录编辑和删除弹窗的对话入口。 */
export function registerRecordChangeTools(ctx: Context, forms: BusinessForms,
  changes: ReturnType<typeof createRecordChangeRegistry>): void {
  ctx.tools.register(defineTool({
    name: 'business_open_record_change',
    description: '按服务目录的 operation_id 与已核实的记录 ID 打开编辑表单或删除确认弹窗。只打开界面，不执行写入。',
    parameters: {
      operation_id: { type: 'string', required: true },
      record_id: { type: 'string', required: true, description: 'Verified record identifier as text; numeric IDs may be written as decimal text.' },
      path_params: { type: 'object', additionalProperties: true },
      changes: { type: 'object', required: true, additionalProperties: true },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') throw new Error('需要已绑定企业账号的工作台会话')
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error('需要已绑定企业账号的工作台会话')
      if (typeof args.operation_id !== 'string' || typeof args.record_id !== 'string'
        || !args.record_id.trim() || args.record_id.length > 256) {
        throw new Error('需要已核实的记录 ID 和操作标识')
      }
      if (changes.pending(agent.id)) return '当前会话已有一张待确认的记录变更表单。'
      const draft = await changes.open(agent.id, args.operation_id, args.record_id, args.changes,
        AbortSignal.timeout(30_000), args.path_params)
      return draft.kind === 'delete' ? '已打开删除确认界面，等待本人点击确认删除。'
        : '已打开编辑复核表单，等待本人检查并点击确认修改。'
    },
  }))
}
