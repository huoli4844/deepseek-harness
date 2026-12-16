/** 验证 voice 服务把采集参数交给 audio-runtime，并在卸载时释放麦克风。 */
import { Context } from '@deepseek-ai/cordis'
import { afterEach, expect, it, vi } from 'vitest'
import { apply } from '../src/client/index.ts'
import { VoiceRuntime } from '../src/client/service.ts'

/** audio-runtime 采集器的替身；只记录是否被启动、静音和停止。 */
interface CaptureStub {
  started: boolean
  muted: boolean
  stopped: boolean
  readonly options: unknown
}

const captures = vi.hoisted(() => [] as CaptureStub[])

vi.mock('@deepseek-ai/dsh-client-audio-runtime', () => ({
  ContinuousCapture: class {
    started = false
    muted = false
    stopped = false
    constructor(_handlers: unknown, readonly options: unknown) {
      captures.push(this)
    }
    async start(): Promise<void> { this.started = true }
    setMuted(muted: boolean): void { this.muted = muted }
    async stop(): Promise<void> { this.stopped = true }
  },
  createBrowserSpeaker: () => ({ available: false, speak: async () => {}, cancel: () => {} }),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  captures.length = 0
})

it('监听句柄转交采集参数，并逐项转发启动、静音与停止', async () => {
  vi.stubGlobal('window', {})
  const ctx = new Context()
  const fiber = ctx.plugin(VoiceRuntime)
  await fiber
  const listening = ctx.voice.listen({
    onSegment: () => {},
    frameMs: 30,
    vad: { threshold: 0.02, onsetFrames: 2, silenceFrames: 20 },
  })
  const capture = captures[0]!
  expect(capture.options).toEqual({ frameMs: 30, vad: { threshold: 0.02, onsetFrames: 2, silenceFrames: 20 } })
  await listening.start()
  listening.setMuted(true)
  expect([capture.started, capture.muted]).toEqual([true, true])
  await listening.stop()
  expect(capture.stopped).toBe(true)
  await fiber.dispose()
})

it('插件入口注册服务，卸载时停止仍在使用的麦克风', async () => {
  vi.stubGlobal('window', {})
  const ctx = new Context()
  const fiber = ctx.plugin({ apply })
  await fiber
  await vi.waitFor(() => { expect(ctx.voice).toBeDefined() })
  const listening = ctx.voice.listen({ onSegment: () => {} })
  await listening.start()
  await fiber.dispose()
  expect(captures[0]!.stopped).toBe(true)
})
