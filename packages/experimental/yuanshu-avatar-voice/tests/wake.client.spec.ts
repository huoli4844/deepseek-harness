/** 唤醒模式使用独立的本机识别替身，验证待机边界、交互与释放。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createVoice, VoiceNotice } from '../src/client/controller.ts'
import type { VoicePorts } from '../src/client/model.ts'
import { isWakePhrase, localWorkspace } from '../src/client/wake.ts'
import { waitForWakeModel } from '../src/client/wake-ready.ts'

afterEach(() => { vi.useRealTimers() })

it('识别服务延后注册并完成缓存检查后自动就绪，隐藏时中止等待', async () => {
  vi.useFakeTimers()
  const provider = (phase: string) => ({ preparation: { phase } })
  const read = vi.fn(async () => provider('standby')).mockRejectedValueOnce(new Error()).mockResolvedValueOnce(provider('checking'))
  const controller = new AbortController()
  const ready = waitForWakeModel(read, controller.signal)
  await vi.advanceTimersByTimeAsync(2000)
  await ready
  expect(read).toHaveBeenCalledTimes(3)
  const waiting = waitForWakeModel(async () => provider('loading'), controller.signal)
  await vi.advanceTimersByTimeAsync(0)
  controller.abort()
  await expect(waiting).rejects.toThrow()
  expect(vi.getTimerCount()).toBe(0)
})

function setup(wakePhrase?: VoicePorts['wakePhrase'], autoWake?: VoicePorts['autoWake']) {
  vi.useFakeTimers()
  let valid = true
  const stop = vi.fn(async () => {})
  const capture = vi.fn<VoicePorts['capture']>(() => ({ start: async () => {}, stop, setMuted: vi.fn() }))
  const local = vi.fn<VoicePorts['transcribe']>(async () => '')
  const prepareWake = vi.fn(async () => local)
  const transcribe = vi.fn(async () => '默认语音')
  const ask = vi.fn(async () => '今天有两个待办。')
  const prepare = vi.fn(async () => {})
  const voice = createVoice({ ...(wakePhrase && { wakePhrase }), ...(autoWake && { autoWake }),
    guard: () => () => valid, prepare, prepareWake, capture, ask, transcribe,
    speaker: { speak: async () => {}, cancel: vi.fn() } })
  const tick = () => vi.advanceTimersByTimeAsync(0)
  const say = async (text: string) => {
    local.mockResolvedValueOnce(text)
    capture.mock.calls[0]?.[1]()
    capture.mock.calls[0]?.[0](new Uint8Array(16000))
    await tick()
  }
  return { voice, local, prepare, prepareWake, capture, transcribe, ask, stop, say, tick,
    switchUser: () => { valid = false }, login: () => { valid = true } }
}

it('先显示形象再登录也能自动待机，隐藏后不再申请麦克风', async () => {
  const { voice, capture, switchUser, login } = setup(undefined, { read: () => true, save: vi.fn() })
  switchUser()
  voice.resumeWake?.()
  await vi.advanceTimersByTimeAsync(2000)
  expect(capture).not.toHaveBeenCalled()
  login()
  await vi.advanceTimersByTimeAsync(2000)
  expect(voice.getSnapshot()).toContain('待唤醒')
  voice.stop()
  switchUser()
  voice.resumeWake?.()
  voice.stop()
  login()
  await vi.advanceTimersByTimeAsync(4000)
  expect(capture).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('待机时切换口令立即生效，对话不中断，关闭后释放订阅', async () => {
  let phrase = '你好，元枢'
  let update = () => {}
  const unsubscribe = vi.fn()
  const { voice, tick, say, ask, capture } = setup({ getSnapshot: () => phrase,
    subscribe: (listener) => { update = listener; return unsubscribe } })
  expect(capture).not.toHaveBeenCalled()
  voice.toggleWake?.()
  await tick()
  phrase = '小星小星'
  update()
  expect(voice.getSnapshot()).toContain(phrase)
  await say('你好元枢')
  await say('请叫小星小星')
  expect(voice.getSnapshot()).toContain('待唤醒')
  await say('小星，小星！')
  expect(voice.getSnapshot()).toBe('聆听中')
  await say('小星小星')
  expect(ask).not.toHaveBeenCalled()
  phrase = '你好，元枢'
  update()
  expect(voice.getSnapshot()).toBe('聆听中')
  await say('退回待机')
  await say('你好袁叔')
  expect(voice.getSnapshot()).toBe('聆听中')
  voice.stop()
  expect(unsubscribe).toHaveBeenCalledOnce()
})

it('仅允许本机入口和独立唤醒短句', () => {
  for (const url of ['dsh-app://app/', 'http://localhost:3080/', 'http://127.0.0.1:3080/']) expect(localWorkspace(new URL(url))).toBe(true)
  for (const url of ['https://localhost.example/', 'https://example.com/', 'dsh-app://external/']) expect(localWorkspace(new URL(url))).toBe(false)
  for (const text of ['你好，元枢。', '你 好 元 书', '你好元樞！']) expect(isWakePhrase(text)).toBe(true)
  for (const text of ['元枢', '请说你好元枢', '你好元枢帮我查待办', '你好，元素', '生产计划', '']) expect(isWakePhrase(text)).toBe(false)
})

it('显示时自动待机，点击仍走手动会话，结束后恢复，关闭后不再自行开启', async () => {
  const save = vi.fn()
  const { voice, tick, prepare, prepareWake, capture } = setup(undefined, { read: () => true, save })
  voice.resumeWake?.()
  voice.resumeWake?.()
  await tick()
  expect(prepareWake).toHaveBeenCalledOnce()
  expect(voice.getSnapshot()).toContain('待唤醒')
  voice.toggle()
  await tick()
  expect(prepare).toHaveBeenCalledOnce()
  expect(voice.getSnapshot()).toBe('聆听中')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(voice.getSnapshot()).toContain('待唤醒')
  voice.toggleWake?.()
  expect(save).toHaveBeenCalledWith(false)
  voice.resumeWake?.()
  await tick()
  expect(capture).toHaveBeenCalledTimes(3)
  expect(voice.getSnapshot()).toBe('')
})

it('唤醒前不创建会话，唤醒后仅发送问题，静默自动回到待机', async () => {
  const { voice, prepare, capture, transcribe, ask, stop, say, tick } = setup()
  expect(voice.wakeEnabled?.()).toBe(false)
  expect(capture).not.toHaveBeenCalled()
  voice.toggleWake?.()
  await tick()
  await say('刚才的元枢会议')
  expect(voice.getSnapshot()).toContain('待唤醒')
  await say('你好，元枢。')
  expect(voice.getSnapshot()).toBe('聆听中')
  expect(ask).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(15000)
  expect(voice.getSnapshot()).toContain('待唤醒')
  await say('你好元枢')
  await say('今天有哪些待办')
  expect(ask.mock.calls).toEqual([['今天有哪些待办', expect.any(AbortSignal), expect.any(Function)]])
  await vi.advanceTimersByTimeAsync(60900)
  expect(voice.getSnapshot()).toContain('待唤醒')
  expect(stop).not.toHaveBeenCalled()
  await say('你好元枢')
  await say('结束对话。')
  expect(voice.getSnapshot()).toContain('待唤醒')
  await say('你好元枢')
  await say('关闭唤醒。')
  expect(voice.wakeEnabled?.()).toBe(false)
  expect(stop).toHaveBeenCalledOnce()
  expect(ask).toHaveBeenCalledOnce()
  expect(prepare).not.toHaveBeenCalled()
  expect(transcribe).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})

it('待办播报及尾音不触发唤醒，恢复后才接受新口令', async () => {
  const { voice, local, tick, capture, say } = setup()
  voice.toggleWake?.()
  await tick()
  voice.announce?.('你好元枢')
  const callbacks = capture.mock.calls[0]!
  callbacks[1]()
  callbacks[0](new Uint8Array(16000))
  await tick()
  callbacks[1]()
  await vi.advanceTimersByTimeAsync(1000)
  callbacks[0](new Uint8Array(16000))
  expect(local).not.toHaveBeenCalled()
  await say('你好元枢')
  expect(voice.getSnapshot()).toBe('聆听中')
  voice.stop()
})

it('待机时的长录音与唤醒完成前已开始的下一段声音均不提交', async () => {
  const { voice, local, tick, capture, ask } = setup()
  voice.toggleWake?.()
  await tick()
  const callbacks = capture.mock.calls[0]!
  callbacks[1]()
  callbacks[0](new Uint8Array(160000))
  expect(local).not.toHaveBeenCalled()
  const pending = Promise.withResolvers<string>()
  local.mockReturnValueOnce(pending.promise)
  callbacks[1]()
  callbacks[0](new Uint8Array(16000))
  callbacks[1]()
  pending.resolve('你好元枢')
  await tick()
  expect(voice.getSnapshot()).toBe('聆听中')
  callbacks[0](new Uint8Array(16000))
  await tick()
  expect(local).toHaveBeenCalledOnce()
  expect(ask).not.toHaveBeenCalled()
  voice.stop()
})

it('本地模型未就绪时不申请麦克风', async () => {
  const { voice, prepareWake, capture, tick } = setup()
  prepareWake.mockRejectedValueOnce(new VoiceNotice('请先准备本地模型'))
  voice.toggleWake?.()
  await tick()
  expect(voice.getSnapshot()).toContain('本地模型')
  expect(voice.wakeEnabled?.()).toBe(false)
  expect(capture).not.toHaveBeenCalled()
})

it('本地识别异常直接释放麦克风，禁止改用默认识别', async () => {
  const { voice, local, transcribe, stop, say, tick } = setup()
  voice.toggleWake?.()
  await tick()
  local.mockRejectedValueOnce(new Error('设备中断'))
  await say('你好元枢')
  expect(voice.wakeEnabled?.()).toBe(false)
  expect(stop).toHaveBeenCalledOnce()
  expect(transcribe).not.toHaveBeenCalled()
})

it('关闭或切换员工时终止识别，迟到结果不能重新开启', async () => {
  for (const mode of ['关闭', '切换']) {
    const { voice, local, stop, tick, capture, switchUser } = setup()
    const pending = Promise.withResolvers<string>()
    local.mockReturnValueOnce(pending.promise)
    voice.toggleWake?.()
    await tick()
    capture.mock.calls[0]?.[0](new Uint8Array(16000))
    if (mode === '关闭') voice.toggleWake?.()
    else switchUser()
    await vi.advanceTimersByTimeAsync(1000)
    expect(local.mock.calls[0]?.[1].aborted).toBe(true)
    pending.resolve('你好元枢')
    await tick()
    expect(voice.getSnapshot()).toBe('')
    expect(stop).toHaveBeenCalledOnce()
  }
})
