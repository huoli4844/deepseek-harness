/** 播报按桌面流式合成、桌面整段合成、系统语音依次回退，任何一步都可以被打断。 */
import { createBrowserSpeaker } from '@deepseek-ai/dsh-client-audio-runtime'
import { SpeechFailure } from './failure.ts'
import { playStream, type SpeechStream } from './pcm-player.ts'

/** 系统语音的匹配条件；没有命中音色名时按索引回退。 */
export interface BrowserVoiceProfile {
  readonly name: RegExp
  readonly index: number
  readonly rate: number
  readonly pitch: number
}

/** 一次播报使用的音色；id 交给桌面桥，profile 决定系统语音回退。 */
export interface VoiceSelection {
  readonly id: string
  readonly profile?: BrowserVoiceProfile
}

/** 播报选项；next 只用于整段合成预取，音量回调驱动口型。 */
export interface SpeakOptions {
  readonly voice: VoiceSelection
  readonly volume?: (rms: number) => void
  readonly next?: string
}

/** 播报端口：一次只播一句，调用方可随时取消。 */
export interface VoiceSpeaker {
  readonly available: boolean
  speak(text: string, options: SpeakOptions): Promise<void>
  cancel(): void
}

type Synthesize = (text: string | null, voice?: string) => Promise<Uint8Array | null>

/**
 * 创建播报端口。
 * @returns 当前环境可用的播报实现；缺少桌面桥时只回退系统语音。
 */
export function createSpeaker(): VoiceSpeaker {
  const desktop = (window as Window & { dshDesktop?: { avatarSpeech?: Synthesize; avatarStream?: SpeechStream } }).dshDesktop
  const native = desktop?.avatarSpeech
  const stream = desktop?.avatarStream
  let current: VoiceSelection | undefined
  const system = createBrowserSpeaker('zh-CN', true, (utterance, voices) => {
    const profile = current?.profile
    if (!profile) return
    const chinese = voices.filter(item => item.localService && /^zh[-_](CN|Hans)/iu.test(item.lang))
    const voice = chinese.find(item => profile.name.test(item.name)) ?? chinese[profile.index % chinese.length]
    if (voice) utterance.voice = voice
    utterance.rate = profile.rate
    utterance.pitch = profile.pitch
  })
  let active: AbortController | undefined
  let pending: { text: string; voice: string; audio: ReturnType<Synthesize> } | undefined
  /** 播放桌面整段合成；没有音频或环境不可用时返回 false 交给系统语音。 */
  async function playNative(text: string, options: SpeakOptions, prepared: typeof pending,
    signal: AbortSignal): Promise<boolean> {
    const { voice, volume, next } = options
    const bytes = await (prepared?.text === text && prepared.voice === voice.id
      ? prepared.audio
      : native?.(text, voice.id))
    if (signal.aborted) return true
    if (!bytes?.length) return false
    const context = new AudioContext()
    try {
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
        if (next && !stream && native) pending = { text: next, voice: voice.id, audio: native(next, voice.id).catch(() => null) }
        signal.addEventListener('abort', () => { player.stop(); finish() }, { once: true })
        if (volume) tick()
      })
      return true
    } finally {
      await context.close().catch(() => {})
    }
  }
  async function speak(text: string, options: SpeakOptions): Promise<void> {
    const prepared = pending
    pending = undefined
    const job = new AbortController()
    active = job
    const { signal } = job
    current = options.voice
    try {
      if (stream && typeof AudioContext !== 'undefined') {
        if (await playStream(stream, text, options.voice.id, signal, options.volume)) return
        if (signal.aborted) return
      }
      if (native && typeof AudioContext !== 'undefined') {
        let played = false
        try { played = await playNative(text, options, prepared, signal) }
        catch (_error) { /* 合成、解码或音频环境失败时沿用系统语音 */ }
        if (played || signal.aborted) return
      }
      if (!system.available) throw new SpeechFailure('unavailable')
      signal.addEventListener('abort', () => { system.cancel() }, { once: true })
      await system.speak(text).catch(() => { throw new SpeechFailure('failed') })
    } finally { if (active === job) active = undefined }
  }
  return {
    available: system.available || Boolean(native),
    speak,
    cancel() {
      pending = undefined
      active?.abort()
      void native?.(null).catch(() => {})
    },
  }
}
