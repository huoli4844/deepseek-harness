/** 将本机单声道采样按音频时钟连续排播，不采集输入或访问会话。 */
export type StreamSpeech = (text: string, avatar: string, receive: (bytes: Uint8Array) => void) => Promise<boolean>

/** 第一块抵达即排播，等待末块播完才释放防回音保护。已开口的句子禁止回退重读。 */
export async function playStream(stream: StreamSpeech, text: string, avatar: string, signal: AbortSignal,
  volume?: (rms: number) => void): Promise<boolean> {
  const context = new AudioContext()
  const ended = Promise.withResolvers<void>()
  let cursor = 0
  let count = 0
  let done = false
  let frame = 0
  let started = false
  let failed = false
  const abort = () => { ended.resolve(); void context.close().catch(() => {}) }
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
      if (signal.aborted || done || failed || !bytes.length) return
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
        started = true
        if (volume && !frame) tick()
      } catch { failed = true }
    }
    const ok = await stream(text, avatar, receive).catch(() => false)
    done = true
    if (count) await ended.promise
    if (signal.aborted) return true
    if (started && (!ok || failed)) throw new Error('语音流中断')
    return started
  } finally {
    signal.removeEventListener('abort', abort)
    if (frame) cancelAnimationFrame(frame)
    if (!signal.aborted) await context.close().catch(() => {})
  }
}
