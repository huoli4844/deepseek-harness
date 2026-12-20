// @vitest-environment jsdom
/** 两租户使用独立服务实例，验证隐私、静默、延迟返回和提醒去重。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createAssistantService } from '../../yuanshu-platform-core/src/client/app/assistant-service.ts'
import { start } from '../src/client/index.ts'
import { storageFor } from '../src/client/source.ts'
import { muted, select } from '../src/client/viewmodel.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  return await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
})

const now = Date.parse('2026-12-13T10:00:00+08:00')
const item = { id: 'a', title: '内部合同', dueAt: null, createdAt: new Date(now + 1).toISOString(),
  updatedAt: '', note: null, done: false, remindedAt: null }
const due = { ...item, id: 'b', dueAt: new Date(now - 1).toISOString() }
const soon = { ...item, id: 'c', dueAt: new Date(now + 3600_000).toISOString() }
afterEach(() => { vi.useRealTimers(); localStorage.clear() })

it('启动时等待语音服务和身份就绪，进入待唤醒即播报一次，无需点击', async () => {
  vi.useFakeTimers({ now })
  const unused = async (): Promise<never> => { throw new Error('不能创建会话') }
  const service = createAssistantService({ openSession: unused, openExisting: unused, createSession: unused,
    account: vi.fn(async () => '5:1').mockRejectedValueOnce(new Error()), identityGuard: () => () => true })
  service.reminders.source.set({ read: async () => ({ owner: '5-1', data: [due] }) })
  service.reminders.visible.set(true)
  const dispose = start(service)
  await vi.advanceTimersByTimeAsync(5000)
  let status = '准备中'
  let notify = () => {}
  const announce = vi.fn()
  service.voice.set({ announce, stop: vi.fn(), toggle: vi.fn(), getSnapshot: () => status,
    subscribe: (listener) => { notify = listener; return () => {} } })
  expect(announce).not.toHaveBeenCalled()
  status = '待唤醒'
  notify()
  await vi.advanceTimersByTimeAsync(0)
  expect(announce).toHaveBeenCalledWith('你有 1 项待办未完成，其中 1 项已逾期')
  notify()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(announce).toHaveBeenCalledOnce()
  dispose()
  expect(vi.getTimerCount()).toBe(0)
})

it('启动汇总覆盖历史待办、排除已完成，下一轮不重复播报，空清单保持安静', () => {
  const p = storageFor('12:8').read()
  const history = { since: now, seen: [] }
  const items = [{ ...item, createdAt: new Date(now - 1000).toISOString() }, due, soon, { ...item, id: 'done', done: true }]
  const result = select(items, p, history, now, true)
  expect(result?.speech).toBe('你有 3 项待办未完成，其中 1 项已逾期')
  expect(select(items, p, result?.history ?? history, now + 60_000)).toBeUndefined()
  expect(select([], p, history, now, true)).toBeUndefined()
})

it('本机已关闭的偏好和免打扰优先，损坏的设置不自动开口', () => {
  const db = storageFor('12:8')
  db.save({ ...db.read(), quiet: true, from: '00:00', to: '00:00' })
  expect(muted(db.read(), now)).toBe(true)
  db.save({ ...db.read(), enabled: false })
  expect(db.read().enabled).toBe(false)
  localStorage.setItem(db.key, '{')
  expect(db.read().speak).toBe(false)
})

it('按北京时间跨午夜静默，逾期优先，首次开启不把历史清单算作新增', () => {
  const p = { ...storageFor('1:2').read(), enabled: true, quiet: true }
  expect(muted(p, now)).toBe(false)
  expect(muted(p, now + 14 * 3600_000)).toBe(true)
  const items = [item, soon, due, { ...item, id: 'd', createdAt: new Date(now - 1).toISOString() }]
  let history = { since: now, seen: [] as string[] }
  for (const label of ['逾期', '24 小时', '新增 1 项']) {
    const result = select(items, p, history, now)
    if (!result) throw new Error('未生成提醒')
    expect(result.text).toContain(label)
    expect(result.speech).not.toContain(item.title)
    history = result.history
  }
  expect(select(items, p, history, now)).toBeUndefined()
  expect(select(items, p, history, now + 3600_000)?.text).toContain('逾期')
})

it.each(['7:2', '12:8'])('账号 %s 默认播报，启动汇总一次，重启重新汇总，切换账号丢弃旧结果', async (account) => {
  vi.useFakeTimers({ now })
  const unused = async (): Promise<never> => { throw new Error('不能创建会话') }
  const service = createAssistantService({ openSession: unused, openExisting: unused, createSession: unused,
    account: async () => account, identityGuard: () => () => true })
  const channel = service.reminders
  const announce = vi.fn()
  let status = '正在回答'
  service.voice.set({ announce, stop: vi.fn(), toggle: vi.fn(), getSnapshot: () => status, subscribe: () => () => {} })
  const read = vi.fn(async () => ({ owner: account.replace(':', '-'), data: [item] }))
  channel.source.set({ read })
  channel.visible.set(true)
  let dispose = start(service)
  await vi.advanceTimersByTimeAsync(0)
  expect(channel.preferences.getSnapshot()?.enabled).toBe(true)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(read).not.toHaveBeenCalled()
  status = ''
  await vi.advanceTimersByTimeAsync(60_000)
  expect(channel.message.getSnapshot()).toBe('你有 1 项待办未完成')
  expect(announce).toHaveBeenCalledWith('你有 1 项待办未完成')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(announce).toHaveBeenCalledOnce()
  dispose()
  dispose = start(service)
  await vi.advanceTimersByTimeAsync(0)
  expect(announce).toHaveBeenCalledTimes(2)
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof read>>>()
  read.mockReturnValueOnce(pending.promise)
  await vi.advanceTimersByTimeAsync(60_000)
  account = '9:3'
  storageFor(account).save({ ...storageFor(account).read(), enabled: false })
  service.reset()
  pending.resolve({ owner: '7-2', data: [{ ...item, id: 'late' }] })
  await vi.advanceTimersByTimeAsync(0)
  expect(channel.preferences.getSnapshot()?.enabled).toBe(false)
  expect(announce).toHaveBeenCalledTimes(2)
  dispose()
  expect(vi.getTimerCount()).toBe(0)
})
