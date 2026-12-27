/** 在员工提及批量删除时提供当前宿主能力，避免历史对话中的旧结论覆盖实际工具。 */
import type { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    'yuanshu-delete-review': { kind: 'yuanshu-delete-review'; form: 'instructions' }
  }
}

function needsBatchDeleteGuidance(text: string) {
  return /批量删|批删|(?:成批|批量|一次性).{0,16}删除|batch delet/iu.test(text)
}

export function registerDeleteReviewGuidance(ctx: Context) {
  ctx.on('agent/pre-step', async ({ agent, messages }, next) => {
    const decision = await next()
    if (decision.kind !== 'enter' || agent.session.header.origin === 'subagent'
      || !messages.some(message => message.source.kind === 'user' && message.content.some(block => block.type === 'text' && needsBatchDeleteGuidance(block.text)))) return decision
    return { ...decision, messages: [...decision.messages, createUserMessage({
      source: { kind: 'yuanshu-delete-review', form: 'instructions' },
      content: [{ type: 'text', text: '当前工作台支持同表多选删除复核。按本轮用户意图办理。要求打开批量删除弹窗时，使用当前工具定义重新核对，忽略旧回复对工具能力的推断。'
        + '项目先查询“项目 DELETE”核对权限，在已授权范围核实完整项目编码清单，将编码数组传入 business_open_record_change 的 record_ids，传准确 operation_id 和 changes={}。'
        + '整个数组对应一个复核窗口。收到工具回执后报告结果，受阻时说明实际错误。用户只在窗口内确认执行。' }],
    })] }
  })
}
