/** 模拟音频时钟，验证逐块排播和打断，不使用真实外放。 */
import { afterEach, expect, it, vi } from 'vitest'
import { playStream } from '../src/client/pcm-player.ts'

afterEach(() => { vi.unstubAllGlobals() })

function setup() {
  const starts: number[] = []
  const nodes: { onended: () => void }[] = []
  const close = vi.fn(async () => {})
  const clock = { now: 1 }
  vi.stubGlobal('AudioContext', class {
    get currentTime() { return clock.now }
    close = close
    createAnalyser() { return { connect: vi.fn(), fftSize: 128 } }
    createBuffer(_: number, size: number, rate: number) { return { duration: size / rate, getChannelData: () => new Float32Array(size) } }
    createBufferSource() {
      const node = { onended: () => {}, start: (time: number) => starts.push(time), connect: vi.fn() }
      nodes.push(node)
      return node
    }
  })
  return { starts, nodes, close, clock }
}

it('合成未结束时启动首块，连续调度并等待最后一块播完', async () => {
  const { starts, nodes, close, clock } = setup()
  const ready = Promise.withResolvers<boolean>()
  const playing = playStream((_text, _id, emit) => {
    emit(new Uint8Array(24000))
    clock.now = 1.61
    emit(new Uint8Array(24000))
    return ready.promise
  }, '早上好', 'female-pro', new AbortController().signal)
  expect(starts).toEqual([1.025, 1.635])
  ready.resolve(true)
  await Promise.resolve()
  nodes[0]!.onended()
  expect(close).not.toHaveBeenCalled()
  nodes[1]!.onended()
  expect(await playing).toBe(true)
  expect(close).toHaveBeenCalledOnce()
})

it('打断立即关闭播放，后到的采样不会排入播放器', async () => {
  const { starts, close } = setup()
  const job = new AbortController()
  await playStream(async (_text, _id, emit) => {
    emit(new Uint8Array(4))
    job.abort()
    emit(new Uint8Array(4))
    return false
  }, '早上好', 'female-pro', job.signal)
  expect(starts).toHaveLength(1)
  expect(close).toHaveBeenCalledOnce()
})
