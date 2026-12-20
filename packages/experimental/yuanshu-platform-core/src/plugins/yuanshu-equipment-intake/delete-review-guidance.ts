/** 在员工提及批量删除时提供当前宿主能力，避免历史对话中的旧结论覆盖实际工具。 */
import type { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { localizedFor } from '../../host-locale.ts'
import { DELETE_REVIEW_GUIDANCE } from '../../locale-prompts.ts'

declare module '@deepseek-ai/dsh-llm' {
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
      content: [{ type: 'text', text: localizedFor(ctx, DELETE_REVIEW_GUIDANCE.zh, DELETE_REVIEW_GUIDANCE.en) }],
    })] }
  })
}
