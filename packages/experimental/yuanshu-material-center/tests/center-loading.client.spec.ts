// @vitest-environment jsdom
/** 物资中心加载回归：完整分区先行展示，慢来源未完成时保持 loading。 */
import { expect, it, vi } from 'vitest'
import { createMaterialCenterSource } from '../src/client/modules/material-center/source.ts'
import type { MaterialSnapshot } from '../src/client/modules/material-center/model.ts'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

it('完整物资分区先展示，慢来源未完成时保持 loading', async () => {
  const gate = deferred<undefined>()
  const read = async (resource: string) => {
    if (resource === 'arrivals') await gate.promise
    return { items: [], total: 0 }
  }
  const publish = vi.fn<(data: MaterialSnapshot) => void>()
  const work = createMaterialCenterSource(read)(new AbortController().signal, publish)
  await vi.waitFor(() => { expect(publish).toHaveBeenCalled() })
  expect(publish.mock.lastCall?.[0].arrivals.state).toBe('loading')
  gate.resolve(undefined)
  const result = await work
  expect(result.arrivals.state).toBe('ready')
})
