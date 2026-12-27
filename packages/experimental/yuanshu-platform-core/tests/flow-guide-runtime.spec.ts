/** 成功回执后的编排验证：自动只读查询、同会话跟进、持久化恢复与引导故障隔离。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { appendPluginRecord } from '@deepseek-ai/dsh-session-store'
import { readDailyEvidence, recordedOwners } from '../src/plugins/yuanshu-work-evidence/index.ts'
import { SessionId } from '@deepseek-ai/dsh-session'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
import { createTestSession } from './session-fixture.ts'
import { FlowGuideSource } from '../src/plugins/yuanshu-business-flow-guide/source.ts'
import { latestFlowSuccess, registerFlowGuide } from '../src/plugins/yuanshu-business-flow-guide/index.ts'
import { publishBusinessSuccess } from '../src/plugins/yuanshu-business-flow-guide/success-events.ts'
afterEach(() => { vi.restoreAllMocks() })
async function replaySession(original: ReturnType<typeof createTestSession>) {
  const snapshot = { header: original.header, events: await original.readEvents() }
  const { header, events } = JSON.parse(JSON.stringify(snapshot)) as typeof snapshot
  return createTestSession(original.id, events, header)
}

it('真实成功事件仅触发一次同会话引导并保存事项目标，引导失败不会要求重复保存', async ({ onTestFinished }) => {
  const original = createTestSession(SessionId('flow-runtime'))
  appendPluginRecord(original, 'plugin:yuanshu-workbench/flow-target', { flowKey: 'test-flow' })
  const session = await replaySession(original)
  const forms = new BusinessForms(new WorkRecords('https://cloud.test'))
  forms.bind({ session, identity: { user: 8, tenant: 7, canWrite: true }, verifiedAt: Date.now(),
    credential: { authorization: 'Bearer secret-test', tenant: '7' } })
  const followup = vi.fn(), cleanups: (() => void)[] = []
  onTestFinished(() => { for (const cleanup of cleanups.reverse()) cleanup() })
  const ctx = {
    tools: { register: vi.fn() }, skills: { registerProvider: vi.fn() }, on: vi.fn(),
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
  expect(read.mock.calls[0]?.[4]).toBe('test-flow')
  const message = JSON.stringify(followup.mock.calls)
  expect(message).toContain('业务操作已成功')
  expect(message).toContain('不要重复保存')
  expect(message).not.toContain('secret-test')
  expect(await latestFlowSuccess(ctx as never, session)).toEqual(event)
})

it('回放会话保留员工归属和成功回执，日报只采集员工输入', async () => {
  const original = createTestSession(SessionId('flow-replay'))
  const owner = { tenant: 7, user: 8 }
  const receipt = { id: 'confirmed', session: original.id, method: 'POST', path: '/api/v1/items',
    title: '事项', recordId: '42', pathParams: {} }
  appendPluginRecord(original, 'plugin:yuanshu-workbench/account-owner', owner)
  appendPluginRecord(original, 'plugin:yuanshu-workbench/flow-success', receipt)
  original.append('turn/start', { turn: 1 })
  const sources = [{ kind: 'user' }, { kind: 'yuanshu-flow-guide' },
    { kind: 'yuanshu-delete-review', form: 'instructions' }] as const
  for (const source of sources) {
    original.append('user/message', createUserMessage({ source, content: [{ type: 'text', text: source.kind }] }),
      { surfaceOp: 'append' })
  }
  const restored = await replaySession(original)
  const replay = await restored.readEvents()
  expect(recordedOwners(replay)).toEqual([owner])
  expect(replay.flatMap(event => event.type === 'user/message' ? [event.data.source] : [])).toEqual(sources)
  const ctx = { sessionQuery: { readSession: async () => ({ events: replay, inheritedEventCount: 0 }) } }
  expect(await latestFlowSuccess(ctx as never, restored)).toEqual(receipt)
  const page = await readDailyEvidence(ctx as never, [restored], new AbortController().signal, 60)
  expect(page.evidence.map(item => item.text)).toEqual(['user'])
})
