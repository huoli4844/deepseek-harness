/** 模拟浏览器采集与解码，验证播报静音边界，不访问真实设备。 */
import { afterEach, expect, it, vi } from 'vitest'
import { ContinuousCapture } from '@deepseek-ai/dsh-client-audio-runtime/src/capture.ts'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('静音禁用音轨并作废迟到的解码，恢复后仅交付新录音', async () => {
  vi.useFakeTimers()
  const track = { enabled: true, addEventListener: vi.fn(), stop: vi.fn() }
  const stream = { getTracks: () => [track] }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => stream } })
  let level = 0.2
  const decoded = Promise.withResolvers<{ duration: number }>()
  const decode = vi.fn(() => decoded.promise)
  const source = { connect: vi.fn(), start: vi.fn() }
  vi.stubGlobal('AudioContext', class {
    createAnalyser() { return { getFloatTimeDomainData: (data: Float32Array) => data.fill(level) } }
    createMediaStreamSource() { return source }
    decodeAudioData = decode
    async close() {}
  })
  vi.stubGlobal('OfflineAudioContext', class {
    createBufferSource() { return source }
    async startRendering() { return { getChannelData: () => new Float32Array(16000) } }
  })
  vi.stubGlobal('MediaRecorder', class {
    ondataavailable?: (event: { data: Blob }) => void
    onstop?: () => void
    start() {}
    stop() { this.ondataavailable?.({ data: new Blob(['录音']) }); this.onstop?.() }
  })
  const onSegment = vi.fn()
  const onset = vi.fn()
  const capture = new ContinuousCapture({ onSegment, onSpeechChange: onset })
  await capture.start()
  await vi.advanceTimersByTimeAsync(300)
  level = 0
  await vi.advanceTimersByTimeAsync(800)
  expect(decode).toHaveBeenCalledOnce()
  capture.setMuted(true)
  expect(track.enabled).toBe(false)
  level = 0.3
  await vi.advanceTimersByTimeAsync(2000)
  expect(onset).toHaveBeenCalledTimes(2)
  capture.setMuted(false)
  expect(track.enabled).toBe(true)
  decoded.resolve({ duration: 1 })
  await vi.advanceTimersByTimeAsync(300)
  expect(onSegment).not.toHaveBeenCalled()
  level = 0
  await vi.advanceTimersByTimeAsync(800)
  expect(onSegment).toHaveBeenCalledOnce()
  await capture.stop()
})
