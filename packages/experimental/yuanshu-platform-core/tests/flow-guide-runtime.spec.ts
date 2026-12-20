/** 成功回执后的编排验证：自动只读查询、同会话跟进、持久化恢复与引导故障隔离。 */
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
import { createTestSession } from './session-fixture.ts'
import { FlowGuideSource } from '../src/plugins/yuanshu-business-flow-guide/source.ts'
import { latestFlowSuccess, registerFlowGuide } from '../src/plugins/yuanshu-business-flow-guide/index.ts'
import { publishBusinessSuccess } from '../src/plugins/yuanshu-business-flow-guide/success-events.ts'
vi.mock('@deepseek-ai/dsh-tools', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-tools')>()
  return { ...actual, defineTool: (tool: unknown) => tool }
})
afterEach(() => { vi.restoreAllMocks() })
it('真实成功事件仅触发一次同会话引导并保存事项目标，引导失败不会要求重复保存', async () => {
  const session = createTestSession(SessionId('flow-runtime'))
  const forms = new BusinessForms(new WorkRecords('https://cloud.test'))
  forms.bind({ session, identity: { user: 8, tenant: 7, canWrite: true }, verifiedAt: Date.now(),
    credential: { authorization: 'Bearer secret-test', tenant: '7' } })
  const followup = vi.fn(), cleanups: (() => void)[] = []
  const ctx = {
    tools: { register: vi.fn(() => () => { }) }, skills: { registerProvider: vi.fn() }, on: vi.fn(),
    sessions: { flush: vi.fn(async () => true) },
    sessionQuery: { readSession: async () => ({ events: await session.readEvents() }) },
    logger: { warn: vi.fn() }, get: () => ({ get: () => ({ session, followup }) }),
    effect: (effect: () => (() => void)) => { cleanups.push(effect()) },
  }
  const read = vi.spyOn(FlowGuideSource.prototype, 'afterSuccess').mockRejectedValue(new Error('暂不可读'))
  registerFlowGuide(ctx as never, forms, 'https://cloud.test', {} as never, '/skill/SKILL.md')
  const event = { id: 'real-success', session: session.id, method: 'POST', path: '/api/v1/apps/shaoshi/arrivals',
    title: '到货单', recordId: '42', receiptField: 'id', pathParams: {} }
  publishBusinessSuccess(forms, event); publishBusinessSuccess(forms, event)
  await vi.waitFor(() => { expect(followup).toHaveBeenCalledOnce() })
  expect(read).toHaveBeenCalledOnce()
  const message = JSON.stringify(followup.mock.calls)
  expect(message).toContain('业务操作已成功')
  expect(message).toContain('不要重复保存')
  expect(message).not.toContain('secret-test')
  expect(await latestFlowSuccess(ctx as never, session)).toEqual(event)
  cleanups.forEach((cleanup) => { cleanup() })
})
