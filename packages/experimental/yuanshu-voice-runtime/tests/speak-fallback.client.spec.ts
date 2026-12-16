/** 流式回包失败后的回退链：音色切换即时生效、中断不重试、取消后不再出声。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createSpeaker } from '../src/client/speaker.ts'
import { playStream } from '../src/client/pcm-player.ts'

vi.mock('../src/client/pcm-player.ts', () => ({ playStream: vi.fn() }))
const stream = vi.mocked(playStream)
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks() })

function setup() {
  const native = vi.fn(async (_text: string | null, _voice?: string) => null)
  const heard: string[] = []
  const voices = ['Tingting', 'Eddy']
  vi.stubGlobal('AudioContext', vi.fn())
  vi.stubGlobal('window', { dshDesktop: { avatarStream: vi.fn(), avatarSpeech: native } })
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = '' })
  vi.stubGlobal('speechSynthesis', {
    cancel: vi.fn(),
    getVoices: () => voices.map(name => ({ name, localService: true, lang: 'zh-CN' })),
    speak(utterance: SpeechSynthesisUtterance) {
      heard.push(utterance.voice?.name ?? '')
      utterance.onend?.({} as SpeechSynthesisEvent)
    },
  })
  return { speaker: createSpeaker(), native, heard }
}

it('音色切换即时应用于下一句流式播报', async () => {
  const { speaker } = setup()
  stream.mockResolvedValue(true)
  await speaker.speak('第一句', { voice: { id: 'female-pro' } })
  await speaker.speak('第二句', { voice: { id: 'male-cartoon' } })
  expect(stream.mock.calls.map(call => call.slice(1, 3))).toEqual([
    ['第一句', 'female-pro'], ['第二句', 'male-cartoon'],
  ])
})

it('语音流中断后向上抛出，不重试也不回退', async () => {
  const { speaker, native, heard } = setup()
  stream.mockRejectedValue(new Error('语音流中断'))
  await expect(speaker.speak('播放中断', { voice: { id: 'female-pro' } })).rejects.toThrow('语音流中断')
  expect(stream).toHaveBeenCalledOnce()
  expect(native).not.toHaveBeenCalled()
  expect(heard).toEqual([])
})

it('空流回包后回退本机合成，本机为空再回退系统语音', async () => {
  const { speaker, native, heard } = setup()
  stream.mockResolvedValue(false)
  await speaker.speak('开始', { voice: { id: 'female-pro', profile: { name: /Tingting/iu, index: 0, rate: 1, pitch: 1 } } })
  expect(native).toHaveBeenCalledWith('开始', 'female-pro')
  expect(heard).toEqual(['Tingting'])
})

it('取消后不再出声，服务端合成被叫停', async () => {
  const { speaker, native, heard } = setup()
  stream.mockResolvedValue(false)
  const playing = speaker.speak('开始', { voice: { id: 'female-pro' } })
  speaker.cancel()
  await playing
  expect(stream).toHaveBeenCalledOnce()
  expect(native.mock.calls.every(call => call[0] === null)).toBe(true)
  expect(heard).toEqual([])
})
