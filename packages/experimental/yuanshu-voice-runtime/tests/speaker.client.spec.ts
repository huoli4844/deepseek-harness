/** 验证播报端的音量来源、取消和系统语音异常。 */
import { afterEach, expect, it, vi } from 'vitest'
import { SpeechFailure } from '../src/client/failure.ts'
import { createSpeaker } from '../src/client/speaker.ts'

afterEach(() => { vi.unstubAllGlobals() })

it('系统语音报错会上报失败，上一句的结束事件不会结束下一句', async () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = '' })
  const speak = vi.fn<(utterance: SpeechSynthesisUtterance) => void>()
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn(), getVoices: () => [] })
  const speaker = createSpeaker()
  const voice = { id: 'female-pro' }
  const first = speaker.speak('开头', { voice })
  speaker.cancel()
  await first
  const next = speaker.speak('下一句', { voice })
  speak.mock.calls[0]?.[0].onend?.call(speak.mock.calls[0][0], {} as SpeechSynthesisEvent)
  speak.mock.calls[1]?.[0].onerror?.call(speak.mock.calls[1][0], {} as SpeechSynthesisErrorEvent)
  await expect(next).rejects.toBeInstanceOf(SpeechFailure)
})

it('系统回退播报按传入音色切换普通话音色', async () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = '' })
  const names = ['Tingting', 'Eddy', 'Reed', 'Flo']
  const heard: string[] = []
  vi.stubGlobal('speechSynthesis', {
    cancel: vi.fn(),
    getVoices: () => names.map(name => ({ name, lang: 'zh-CN', localService: true })),
    speak(utterance: SpeechSynthesisUtterance) {
      heard.push(utterance.voice?.name ?? '')
      utterance.onend?.({} as SpeechSynthesisEvent)
    },
  })
  const speaker = createSpeaker()
  const profile = (name: RegExp, index: number) => ({ id: name.source, profile: { name, index, rate: 1, pitch: 1 } })
  for (const voice of [profile(/Tingting/iu, 0), profile(/Eddy/iu, 1), profile(/Reed/iu, 2), profile(/Flo/iu, 3)]) {
    await speaker.speak('你好', { voice })
  }
  expect(heard).toEqual(names)
})

it('音量取自播放缓冲区，打断后立即停止播放并关闭音频环境', async () => {
  const volume = vi.fn(), stop = vi.fn(), close = vi.fn(async () => {})
  const native = vi.fn(async () => new Uint8Array([1]))
  vi.stubGlobal('window', { dshDesktop: { avatarSpeech: native } })
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('AudioContext', class {
    close = close
    async decodeAudioData() { return {} }
    createBufferSource() { return { start: vi.fn(), stop, connect: (node: unknown) => node } }
    createAnalyser() { return { connect: vi.fn(), getFloatTimeDomainData: (samples: Float32Array) => { samples.fill(0.25) } } }
  })
  const speaker = createSpeaker()
  const playing = speaker.speak('会议开始。', { voice: { id: 'female-pro' }, volume, next: '下一句。' })
  await vi.waitFor(() => { expect(volume).toHaveBeenCalledWith(0.25) })
  expect(native).toHaveBeenLastCalledWith('下一句。', 'female-pro')
  speaker.cancel()
  await playing
  expect(stop).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
  expect(native).toHaveBeenLastCalledWith(null)
  const restart = speaker.speak('下一句。', { voice: { id: 'male-realistic' } })
  expect(native).toHaveBeenLastCalledWith('下一句。', 'male-realistic')
  expect(native).toHaveBeenCalledTimes(4)
  speaker.cancel()
  await restart
})
