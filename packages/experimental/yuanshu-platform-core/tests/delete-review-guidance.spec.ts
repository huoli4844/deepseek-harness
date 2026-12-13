/** 回放出现错误结论的两条员工请求，验证宿主在同一轮把复核窗口的批量参数交给模型。 */
import { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { expect, it } from 'vitest'
import { registerDeleteReviewGuidance } from '../src/plugins/yuanshu-equipment-intake/delete-review-guidance.ts'

it('只对员工批量删除请求附加复核操作说明', async () => {
  const ctx = new Context()
  try {
    registerDeleteReviewGuidance(ctx)
    for (const text of ['我需要批量删除这些今天新建的这些项目。', '弹窗给我进行批量删除', '查看今天新建的项目']) {
      const messages = [createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text }] })]
      const decision = await ctx.waterfall('agent/pre-step', {
        agent: { session: { header: {} } } as never, messages, turn: 1, step: 1,
        signal: new AbortController().signal, modelSelection: { provider: 'test', model: 'test' },
      }, async () => ({ kind: 'enter' as const, messages }))
      if (text.startsWith('查看')) expect(decision).toMatchObject({ messages })
      else {
        expect(decision.kind).toBe('enter')
        if (decision.kind === 'enter') {
          expect(decision.messages).toHaveLength(2)
          expect(JSON.stringify(decision.messages[1]?.content)).toContain('record_ids')
        }
      }
    }
  } finally { await ctx.fiber.dispose() }
})
