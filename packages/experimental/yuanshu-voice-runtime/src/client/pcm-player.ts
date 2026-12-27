/** 将本机单声道采样按音频时钟连续排播，不采集输入或访问会话。 */
import { SpeechFailure } from './failure.ts'

/**
 * 按播放顺序交付本地语音合成的音频块。
 * @param text - 待合成的文本。
 * @param voice - 本地合成器的音色标识。
 * @param receive - 接收 24 kHz 单声道 16 位 PCM 数据的回调。
 * @returns 合成是否成功，播放完成时间由播放器决定。
 */
export type SpeechStream = (text: string, voice: string, receive: (bytes: Uint8Array) => void) => Promise<boolean>

/** 第一块抵达即排播，等待末块播完才结束本次播报。已开口的句子禁止回退重读。 */
export async function playStream(stream: SpeechStream, text: string, voice: string, signal: AbortSignal,
  volume?: (rms: number) => void): Promise<boolean> {
  const context = new AudioContext()
  const ended = Promise.withResolvers<void>()
  let cursor = 0
  let count = 0
  let done = false
  let frame = 0
  const state = { started: false, failed: false, aborted: false }
  const abort = () => {
    state.aborted = true
    ended.resolve()
    void context.close().catch(() => {})
  }
  signal.addEventListener('abort', abort, { once: true })
  try {
    if (context.state === 'suspended') await context.resume()
    if (signal.aborted) return true
    const meter = context.createAnalyser()
    meter.connect(context.destination)
    const samples = new Float32Array(meter.fftSize)
    const tick = () => {
      meter.getFloatTimeDomainData(samples)
      volume?.(Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length))
      frame = requestAnimationFrame(tick)
    }
    const receive = (bytes: Uint8Array) => {
      if (state.aborted || done || state.failed || !bytes.length) return
      try {
        const pcm = new Int16Array(new Uint8Array(bytes).buffer)
        const buffer = context.createBuffer(1, pcm.length, 24000)
        const channel = buffer.getChannelData(0)
        for (const [i, sample] of pcm.entries()) channel[i] = sample / 32768
        const node = context.createBufferSource()
        node.buffer = buffer
        node.connect(meter)
        node.onended = () => { if (--count === 0 && done) ended.resolve() }
        cursor = Math.max(cursor, context.currentTime + 0.025)
        node.start(cursor)
        cursor += buffer.duration
        count++
        state.started = true
        if (volume && !frame) tick()
      } catch { state.failed = true }
    }
    const ok = await stream(text, voice, receive).catch(() => false)
    done = true
    if (count) await ended.promise
    if (state.aborted) return true
    if (state.started && (!ok || state.failed)) throw new SpeechFailure('failed')
    return state.started
  } finally {
    signal.removeEventListener('abort', abort)
    if (frame) cancelAnimationFrame(frame)
    if (!signal.aborted) await context.close().catch(() => {})
  }
}
