/** 对话只打开指定记录的人工复核界面；不向模型暴露编辑和删除执行动作。 */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { createRecordChangeRegistry } from './record-change-registry.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from '../../host-locale.ts'

function recordChangeTool(scope: Context, forms: BusinessForms,
  changes: ReturnType<typeof createRecordChangeRegistry>, language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  return defineTool({
    name: 'business_open_record_change',
    description: t(
      '按服务目录的 operation_id 与已核实的记录 ID 打开编辑表单或删除确认弹窗。项目批删、导出 Excel 清单再选表删除均使用此窗口。只打开界面，不执行写入。',
      'Open the edit form or delete confirmation dialog using the service catalog operation_id and verified record IDs. Project batch deletion and exporting an Excel list then selecting tables for deletion both use this window. Opens the interface only and does not write.'),
    parameters: {
      operation_id: { type: 'string', required: true },
      record_ids: { type: 'array', items: { type: 'string' }, description: t(
        '同一删除操作下本次查询结果的准确记录 ID 列表（项目删除传项目编码），打开多选界面。',
        'Exact record ID list from this query result under the same delete operation (pass project codes for project deletion) to open the multi-select interface.') },
      record_id: { type: 'string', description: t(
        '已核实记录标识的文本；数字 ID 可写成十进制文本。',
        'Verified record identifier as text; numeric IDs may be written as decimal text.') },
      path_params: { type: 'object', additionalProperties: true },
      changes: { type: 'object', required: true, additionalProperties: true },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      const lang = hostLanguage(scope)
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') {
        throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
      }
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) {
        throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
      }
      const ids = args.record_ids
      const target = Array.isArray(ids) && ids.every((id): id is string => typeof id === 'string') ? ids : args.record_id
      if (target === undefined || typeof args.operation_id !== 'string' || (ids !== undefined && (args.record_id !== undefined || !Array.isArray(target)))
        || !(typeof target === 'string' ? target.trim() && target.length <= 256 : Array.isArray(target) && target.length)) {
        throw new Error(localized(lang, '需要已核实的记录 ID 和操作标识', 'A verified record ID and operation identifier are required'))
      }
      if (changes.pending(agent.id)) {
        return localized(lang, '当前会话已有一张待确认的记录变更表单。', 'This session already has a record change form awaiting confirmation.')
      }
      // 多项目分组读取预览，给后续分组留出时间，避免共用单次请求的超时。
      const timeout = Array.isArray(target) ? Math.min(300_000, 30_000 * Math.ceil(target.length / 4)) : 30_000
      const draft = await changes.open(agent.id, args.operation_id, target, args.changes,
        AbortSignal.timeout(timeout), args.path_params)
      return draft.kind === 'delete'
        ? localized(lang, '已打开删除确认界面，等待本人点击确认删除。', 'Deletion confirmation interface opened, waiting for the employee to confirm deletion.')
        : localized(lang, '已打开编辑复核表单，等待本人检查并点击确认修改。', 'Edit review form opened, waiting for the employee to check and confirm changes.')
    },
  })
}

/** 注册单记录编辑和删除弹窗的对话入口；语言切换时重新注册工具描述。 */
export function registerRecordChangeTools(ctx: Context, forms: BusinessForms,
  changes: ReturnType<typeof createRecordChangeRegistry>): void {
  registerLocalizedTools(ctx, language => [ctx.tools.register(recordChangeTool(ctx, forms, changes, language))])
}
