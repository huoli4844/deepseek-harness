// @vitest-environment jsdom
/** 财务中心加载回归：单据不等待逐项目预算成本，未完成的项目不是零预算。 */
import { expect, it, vi } from 'vitest'
import { createFinanceSource } from '../src/client/modules/finance-center/source.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

it('财务单据不等待逐项目预算成本，未完成的项目不是零预算', async () => {
  const gate = deferred<readonly never[]>()
  const publish = vi.fn<(data: FinanceSnapshot) => void>()
  const work = createFinanceSource({ projects: async () => gate.promise,
    read: async () => ({ items: [], total: 0 }) })(new AbortController().signal, publish)
  await vi.waitFor(() => { expect(publish).toHaveBeenCalledTimes(5) })
  expect(publish.mock.lastCall?.[0]).toMatchObject({ contracts: { state: 'ready' }, projects: { state: 'loading' } })
  gate.resolve([])
  expect((await work).projects.state).toBe('ready')
})
