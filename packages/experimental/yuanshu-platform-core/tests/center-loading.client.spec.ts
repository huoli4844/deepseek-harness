// @vitest-environment jsdom
/** 业务集合有界翻页与并行读取回归：不连接真实后台，不依赖耗时阈值。 */
import { expect, it, vi } from 'vitest'
import { completeBusinessRows } from '../src/client/shared/business-collection.ts'
import { boundedRead } from '../src/client/shared/bounded-read.ts'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

it('首页后按批次并行请求后续页，最多四路并行且返回结果保留页序', async () => {
  const gates = new Map([2, 3, 4, 5].map(page => [page, deferred<undefined>()]))
  let active = 0, peak = 0
  const read = vi.fn(async (_resource: string, params: Readonly<Record<string, string>>) => {
    const page = Number(params.page)
    if (page > 1) {
      active++; peak = Math.max(peak, active)
      await gates.get(page)?.promise
      active--
    }
    return { total: 201, items: Array.from({ length: page === 5 ? 1 : 50 }, (_, i) => ({ id: (page - 1) * 50 + i + 1 })) }
  })
  const work = completeBusinessRows('materials', new AbortController().signal, read)
  await vi.waitFor(() => { expect(read).toHaveBeenCalledTimes(5) })
  expect(peak).toBe(4)
  for (const gate of gates.values()) gate.resolve(undefined)
  const rows = await work
  expect(rows.map(row => row.id)).toEqual(Array.from({ length: 201 }, (_, i) => i + 1))
})

it('逐项读取按空闲槽位推进，不等待同批慢项，结果仍按输入排序', async () => {
  const gate = deferred<undefined>(), started: number[] = []
  let active = 0, peak = 0
  const work = boundedRead([0, 1, 2, 3], 2, new AbortController().signal, async (item) => {
    started.push(item); active++; peak = Math.max(peak, active)
    if (item === 0) await gate.promise
    active--
    return item
  })
  await vi.waitFor(() => { expect(started).toEqual([0, 1, 2, 3]) })
  gate.resolve(undefined)
  expect(await work).toEqual([0, 1, 2, 3])
  expect(peak).toBe(2)
})

it('并行页的交叉重复记录不能冒充全集', async () => {
  await expect(completeBusinessRows('materials', new AbortController().signal, async (_resource, params) => {
    const page = Number(params.page)
    return { total: 101, items: Array.from({ length: page === 3 ? 1 : 50 }, (_, i) => ({ id: page === 3 ? 1 : (page - 1) * 50 + i + 1 })) }
  })).rejects.toThrow('Duplicate')
})
