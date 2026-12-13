/** 立绘与 VRM 共用形象音色，缺少桌面音频桥时按系统可用音色回退。 */
import { createBrowserSpeaker } from '../../../client-ui-voice-conversation/src/client/audio-runtime.js'
import { VoiceNotice } from './controller.ts'
import { playStream, type StreamSpeech } from './pcm-player.ts'

type Synthesize = (text: string | null, avatar?: string) => Promise<Uint8Array | null>

function browserProfile(id: string) {
  switch (id) {
    case 'male-cartoon': return { name: /Eddy|Yunxi/iu, index: 2, rate: 1.04, pitch: 1.06 }
    case 'male-realistic': return { name: /Reed|Yunyang|Kangkang/iu, index: 1, rate: 0.93, pitch: 0.91 }
    case 'female-classic': return { name: /Flo|Xiaoyi/iu, index: 3, rate: 0.96, pitch: 1.05 }
    default: return { name: /Tingting|婷婷|Xiaoxiao/iu, index: 0, rate: 0.99, pitch: 1 }
  }
}

/** 只分析当前输出，麦克风信号不参与口型计算。 */
export function createAvatarSpeaker() {
  const desktop = (window as Window & { dshDesktop?: { avatarSpeech?: Synthesize; avatarStream?: StreamSpeech } }).dshDesktop
  const native = desktop?.avatarSpeech
  const stream = desktop?.avatarStream
  let avatar = 'female-pro'
  const system = createBrowserSpeaker('zh-CN', true, (utterance, voices) => {
    const profile = browserProfile(avatar)
    const chinese = voices.filter(v => v.localService && /^zh[-_](CN|Hans)/iu.test(v.lang))
    const voice = chinese.find(v => profile.name.test(v.name)) ?? chinese[profile.index % chinese.length]
    if (voice) utterance.voice = voice
    utterance.rate = profile.rate
    utterance.pitch = profile.pitch
  })
  let active: AbortController | undefined
  let pending: { text: string; avatar: string; audio: ReturnType<Synthesize> } | undefined
  async function speak(text: string, volume?: (rms: number) => void, next?: string): Promise<void> {
    const prepared = pending
    pending = undefined
    const job = new AbortController()
    active = job
    const { signal } = job
    try {
      if (stream && typeof AudioContext !== 'undefined') {
        if (await playStream(stream, text, avatar, signal, volume)) return
        if (signal.aborted) return
      }
      if (native && typeof AudioContext !== 'undefined') {
        let context: AudioContext | undefined
        try {
          const bytes = await (prepared?.text === text && prepared.avatar === avatar ? prepared.audio : native(text, avatar))
          if (signal.aborted) return
          if (bytes?.length) {
            context = new AudioContext()
            const buffer = await context.decodeAudioData(new Uint8Array(bytes).buffer)
            signal.throwIfAborted()
            const player = context.createBufferSource()
            player.buffer = buffer
            const analyser = context.createAnalyser()
            analyser.fftSize = 1024
            const samples = new Float32Array(analyser.fftSize)
            player.connect(analyser).connect(context.destination)
            let frame = 0
            const tick = () => {
              analyser.getFloatTimeDomainData(samples)
              let power = 0
              for (const sample of samples) power += sample * sample
              volume?.(Math.sqrt(power / samples.length))
              frame = requestAnimationFrame(tick)
            }
            await new Promise<void>((resolve) => {
              const finish = () => { cancelAnimationFrame(frame); resolve() }
              player.onended = finish
              player.start()
              // 最多预取下一句，当前播放被打断时同步丢弃。
              if (next && !stream) pending = { text: next, avatar, audio: native(next, avatar).catch(() => null) }
              signal.addEventListener('abort', () => { player.stop(); finish() }, { once: true })
              if (volume) tick()
            })
            return
          }
        } catch { /* 本机合成或解码不可用时，沿用系统语音。 */ }
        finally { await context?.close().catch(() => {}) }
      }
      if (signal.aborted) return
      if (!system.available) throw new VoiceNotice('请安装或启用系统中文语音')
      signal.addEventListener('abort', () => { system.cancel() }, { once: true })
      await system.speak(text).catch(() => { throw new VoiceNotice('无法播报，请检查系统中文语音') })
    } finally { if (active === job) active = undefined }
  }
  return { available: system.available || Boolean(native), speak, setAvatar(id: string) { avatar = id }, cancel() {
    pending = undefined
    active?.abort()
    void native?.(null).catch(() => {})
  } }
}
