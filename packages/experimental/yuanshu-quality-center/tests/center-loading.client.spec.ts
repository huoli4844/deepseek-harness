// @vitest-environment jsdom
/** 质量中心加载回归：完整分区先行展示，切页取消后慢来源不再发布到旧页面。 */
import { expect, it, vi } from 'vitest'
import { createQualitySource } from '../src/client/modules/quality-center/source.ts'
import type { QualitySnapshot } from '../src/client/modules/quality-center/model.ts'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

it('完整质量分区先展示，慢来源未完成时保持 loading', async () => {
  const gate = deferred<undefined>()
  const read = async (resource: string) => {
    if (resource === 'arrivals') await gate.promise
    return { items: [], total: 0 }
  }
  const publish = vi.fn<(data: QualitySnapshot) => void>()
  const work = createQualitySource(read)(new AbortController().signal, publish)
  await vi.waitFor(() => { expect(publish).toHaveBeenCalled() })
  expect(publish.mock.lastCall?.[0].arrivals.state).toBe('loading')
  gate.resolve(undefined)
  const result = await work
  expect(result.arrivals.state).toBe('ready')
})

it('切页取消后慢来源不能再次发布到旧页面', async () => {
  const gate = deferred<undefined>(), controller = new AbortController(), publish = vi.fn()
  const work = createQualitySource(async () => { await gate.promise; return { items: [], total: 0 } })(controller.signal, publish)
  const rejected = expect(work).rejects.toThrow()
  controller.abort(); gate.resolve(undefined)
  await rejected
  expect(publish).not.toHaveBeenCalled()
})
