/** 数字人语音生命周期回归，所有音频、授权和模型调用均使用本地替身。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createVoice } from '../src/client/controller.ts'
import { sentences } from '../src/client/sentences.ts'
import type { VoicePorts } from '../src/client/model.ts'
import { encodeWave } from '../../client-ui-voice-conversation/src/client/wav.ts'

function sample(level = 0.08, duration = 0.5) {
  const audio = new Float32Array(16000 * (duration + 0.6))
  audio.fill(level, 0, 16000 * duration)
  return encodeWave(audio)
}

afterEach(() => { vi.useRealTimers() })

it('超过八十字的完整句子保持连贯，更长回答分段后无丢字', () => {
  const phrase = '今天的交付计划'.repeat(12) + '。'
  expect(sentences(phrase)).toEqual([phrase])
  const long = '需要进一步核对，'.repeat(45) + '请确认。'
  expect(sentences(long).join('')).toBe(long)
})

it('跳过代码、表格和链接地址，保留中文标点与小数', () => {
  expect(sentences('**进度**为 3.5%。请看[详情](https://test.invalid)。\n|单价|金额|\n|3|4|\n```ts\n秘密\n```\n`x`已完成！'))
    .toEqual(['进度为 3.5%。', '请看详情。', '已完成！'])
  expect(sentences('~~~js\n未闭合的代码')).toEqual([])
})

it('仅显示正在播放的一句，打断后不续播，下一轮不受旧回调影响', async () => {
  const { voice, ask, speaker, send, capture } = setup()
  const wait = Promise.withResolvers<undefined>()
  ask.mockResolvedValueOnce('第一句。第二句。第三句。')
  speaker.speak.mockResolvedValueOnce(undefined).mockReturnValueOnce(wait.promise)
  await vi.advanceTimersByTimeAsync(0)
  send()
  await vi.advanceTimersByTimeAsync(0)
  expect(voice.caption?.()).toBe('第二句。')
  capture.mock.calls[0]?.[1]()
  capture.mock.calls[0]?.[0](sample())
  await vi.advanceTimersByTimeAsync(0)
  expect(voice.caption?.()).toBe('第二句。')
  voice.toggle()
  expect(voice.caption?.()).toBe('')
  wait.resolve(undefined)
  await vi.advanceTimersByTimeAsync(0)
  expect(speaker.speak.mock.calls).toEqual([['第一句。', undefined, '第二句。'], ['第二句。', undefined, '第三句。']])
  expect(voice.getSnapshot()).toBe('')
  voice.stop()
})

function setup() {
  vi.useFakeTimers()
  let valid = true
  const stop = vi.fn(async () => {})
  const setMuted = vi.fn()
  const capture = vi.fn<VoicePorts['capture']>(() => ({ start: async () => {}, stop, setMuted }))
  const ask = vi.fn(async (text: string) => `答复${text}`)
  const transcribe = vi.fn(async () => '查询')
  const speaker = { speak: vi.fn(async (_text: string) => {}), cancel: vi.fn() }
  const voice = createVoice({ guard: () => () => valid, prepare: async () => {}, capture, transcribe, ask, speaker })
  voice.toggle()
  const send = () => { capture.mock.calls[0]?.[0](new Uint8Array(1)) }
  return { voice, capture, setMuted, stop, ask, speaker, transcribe, send, changeAccount: () => { valid = false } }
}

it('连续两轮自动发送、回答，静默一分钟后释放麦克风', async () => {
  const { voice, send, speaker, stop } = setup()
  for (const count of [1, 2]) {
    await vi.advanceTimersByTimeAsync(900)
    expect(voice.getSnapshot()).toBe('聆听中')
    send()
    await vi.advanceTimersByTimeAsync(0)
    expect(speaker.speak).toHaveBeenCalledTimes(count)
    expect(speaker.speak).toHaveBeenCalledWith('答复查询')
  }
  await vi.advanceTimersByTimeAsync(60_900)
  expect(stop).toHaveBeenCalledOnce()
  expect(voice.getSnapshot()).toBe('')
  expect(vi.getTimerCount()).toBe(0)
})

it('播报与尾音期间的片段即使延迟返回也不转写，恢复后可以继续提问', async () => {
  const { voice, send, speaker, capture, stop, transcribe, ask, setMuted } = setup()
  const playing = Promise.withResolvers<undefined>()
  speaker.speak.mockReturnValueOnce(playing.promise)
  await vi.advanceTimersByTimeAsync(0)
  send()
  await vi.advanceTimersByTimeAsync(0)
  expect(voice.getSnapshot()).toBe('正在回答')
  expect(setMuted.mock.calls).toEqual([[true]])
  for (const wav of [sample(0.023), sample(0.2, 0.08), sample(), sample()]) {
    capture.mock.calls[0]?.[1]()
    capture.mock.calls[0]?.[0](wav)
    await vi.advanceTimersByTimeAsync(0)
    expect(voice.getSnapshot()).toBe('正在回答')
    expect(speaker.cancel).not.toHaveBeenCalled()
  }
  playing.resolve(undefined)
  await vi.advanceTimersByTimeAsync(899)
  expect(voice.getSnapshot()).toBe('准备聆听')
  capture.mock.calls[0]?.[1]()
  await vi.advanceTimersByTimeAsync(1)
  expect(setMuted.mock.calls).toEqual([[true], [false]])
  expect(voice.getSnapshot()).toBe('聆听中')
  send()
  await vi.advanceTimersByTimeAsync(0)
  expect(transcribe).toHaveBeenCalledOnce()
  expect(ask).toHaveBeenCalledOnce()
  transcribe.mockResolvedValueOnce('查一下进度')
  capture.mock.calls[0]?.[1]()
  send()
  await vi.advanceTimersByTimeAsync(0)
  expect(ask).toHaveBeenCalledTimes(2)
  expect(ask).toHaveBeenLastCalledWith('查一下进度', expect.any(AbortSignal), expect.any(Function))
  expect(speaker.speak).toHaveBeenCalledTimes(2)
  voice.toggle()
  await vi.advanceTimersByTimeAsync(1000)
  expect(setMuted.mock.calls).toEqual([[true], [false], [true]])
  expect(stop).toHaveBeenCalledOnce()
})

it('切换员工后丢弃迟到的识别结果', async () => {
  const { send, changeAccount, ask, stop } = setup()
  await vi.advanceTimersByTimeAsync(0)
  send()
  changeAccount()
  await vi.advanceTimersByTimeAsync(0)
  expect(ask).not.toHaveBeenCalled()
  expect(stop).toHaveBeenCalledOnce()
})

it('取消准备不会打开麦克风', async () => {
  const { voice, capture } = setup()
  voice.stop()
  await vi.advanceTimersByTimeAsync(0)
  expect(capture).not.toHaveBeenCalled()
})

it('识别失败时停止采集并允许再次启动', async () => {
  const { voice, send, transcribe, stop } = setup()
  transcribe.mockRejectedValueOnce(new Error('识别失败'))
  await vi.advanceTimersByTimeAsync(0)
  send()
  await vi.advanceTimersByTimeAsync(0)
  expect(stop).toHaveBeenCalledOnce()
  expect(voice.getSnapshot()).toContain('重试')
  voice.toggle()
  await vi.advanceTimersByTimeAsync(0)
  expect(voice.getSnapshot()).toBe('聆听中')
  voice.stop()
})
