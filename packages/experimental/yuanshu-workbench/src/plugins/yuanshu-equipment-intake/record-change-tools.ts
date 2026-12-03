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
    description: '按服务目录的 operation_id 与已核实的记录 ID 打开编辑表单或删除确认弹窗。项目批删、导出 Excel 清单再选表删除均使用此窗口。只打开界面，不执行写入。',
    parameters: {
      operation_id: { type: 'string', required: true },
      record_ids: { type: 'array', items: { type: 'string' }, description: '同一删除操作下本次查询结果的准确记录 ID 列表（项目删除传项目编码），打开多选界面。' },
      record_id: { type: 'string', description: 'Verified record identifier as text; numeric IDs may be written as decimal text.' },
      path_params: { type: 'object', additionalProperties: true },
      changes: { type: 'object', required: true, additionalProperties: true },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') throw new Error('需要已绑定企业账号的工作台会话')
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error('需要已绑定企业账号的工作台会话')
      const ids = args.record_ids
      const target = Array.isArray(ids) && ids.every((id): id is string => typeof id === 'string') ? ids : args.record_id
      if (target === undefined || typeof args.operation_id !== 'string' || (ids !== undefined && (args.record_id !== undefined || !Array.isArray(target)))
        || !(typeof target === 'string' ? target.trim() && target.length <= 256 : Array.isArray(target) && target.length)) {
        throw new Error('需要已核实的记录 ID 和操作标识')
      }
      if (changes.pending(agent.id)) return '当前会话已有一张待确认的记录变更表单。'
      // 多项目分组读取预览，给后续分组留出时间，避免共用单次请求的超时。
      const timeout = Array.isArray(target) ? Math.min(300_000, 30_000 * Math.ceil(target.length / 4)) : 30_000
      const draft = await changes.open(agent.id, args.operation_id, target, args.changes,
        AbortSignal.timeout(timeout), args.path_params)
      return draft.kind === 'delete' ? '已打开删除确认界面，等待本人点击确认删除。'
        : '已打开编辑复核表单，等待本人检查并点击确认修改。'
    },
  }))
}
