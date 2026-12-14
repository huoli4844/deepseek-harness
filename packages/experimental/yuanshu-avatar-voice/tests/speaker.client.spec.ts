/** 验证播报端的音量来源、取消和语音服务异常。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createAvatarSpeaker } from '../src/client/speaker.ts'

afterEach(() => { vi.unstubAllGlobals() })

it('系统语音报错会提示用户，上一句的结束事件不会结束下一句', async () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = '' })
  const speak = vi.fn<(utterance: SpeechSynthesisUtterance) => void>()
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn(), getVoices: () => [] })
  const speaker = createAvatarSpeaker()
  const first = speaker.speak('开头')
  speaker.cancel()
  await first
  const next = speaker.speak('下一句')
  speak.mock.calls[0]?.[0].onend?.call(speak.mock.calls[0][0], {} as SpeechSynthesisEvent)
  speak.mock.calls[1]?.[0].onerror?.call(speak.mock.calls[1][0], {} as SpeechSynthesisErrorEvent)
  await expect(next).rejects.toThrow('请检查系统中文语音')
})

it('系统回退播报随内置形象切换普通话音色', async () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = '' })
  const names = ['Tingting', 'Eddy', 'Reed', 'Flo']
  const heard: string[] = []
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), getVoices: () => names.map(name => ({ name, lang: 'zh-CN', localService: true })),
    speak(utterance: SpeechSynthesisUtterance) {
      heard.push(utterance.voice?.name ?? '')
      utterance.onend?.({} as SpeechSynthesisEvent)
    } })
  const speaker = createAvatarSpeaker()
  for (const id of ['female-pro', 'male-cartoon', 'male-realistic', 'female-classic']) {
    speaker.setAvatar(id)
    await speaker.speak('你好')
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
  const speaker = createAvatarSpeaker()
  const playing = speaker.speak('会议开始。', volume, '下一句。')
  await vi.waitFor(() => { expect(volume).toHaveBeenCalledWith(0.25) })
  expect(native).toHaveBeenLastCalledWith('下一句。', 'female-pro')
  speaker.cancel()
  await playing
  expect(stop).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
  expect(native).toHaveBeenLastCalledWith(null)
  speaker.setAvatar('male-realistic')
  const restart = speaker.speak('下一句。')
  expect(native).toHaveBeenLastCalledWith('下一句。', 'male-realistic')
  expect(native).toHaveBeenCalledTimes(4)
  speaker.cancel()
  await restart
})
