// @vitest-environment jsdom
/** 看板加载回归：有界翻页、分区先行及取消隔离，不连接真实后台或依赖耗时阈值。 */
import { expect, it, vi } from 'vitest'
import { completeBusinessRows } from '../src/client/shared/business-collection.ts'
import { createMaterialCenterSource } from '../src/client/modules/material-center/source.ts'
import { createQualitySource } from '../src/client/modules/quality-center/source.ts'
import { createFinanceSource } from '../src/client/modules/finance-center/source.ts'
import { createDashboardSource } from '../../yuanshu-procurement-center/src/client/modules/procurement-center/dashboard-source.ts'
import { boundedRead } from '../src/client/shared/bounded-read.ts'

import type { MaterialSnapshot } from '../src/client/modules/material-center/model.ts'
import type { QualitySnapshot } from '../src/client/modules/quality-center/model.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'
import type { ProcurementDashboardData } from '../../yuanshu-procurement-center/src/client/modules/procurement-center/dashboard-model.ts'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
it('首页后同时请求两页，最多两路并行且返回结果保留页序', async () => {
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
  await vi.waitFor(() => { expect(read).toHaveBeenCalledTimes(3) })
  gates.get(3)?.resolve(undefined); gates.get(2)?.resolve(undefined)
  await vi.waitFor(() => { expect(read).toHaveBeenCalledTimes(5) })
  gates.get(5)?.resolve(undefined); gates.get(4)?.resolve(undefined)
  const rows = await work
  expect(peak).toBe(2)
  expect(rows.map(row => row.id)).toEqual(Array.from({ length: 201 }, (_, i) => i + 1))
})
it('完整物资和质量分区先展示，慢来源未完成时保持loading', async () => {
  for (const center of ['material', 'quality'] as const) {
    const gate = deferred<undefined>()
    const read = async (resource: string) => {
      if (resource === 'arrivals') await gate.promise
      return { items: [], total: 0 }
    }
    const publish = vi.fn<(data: MaterialSnapshot | QualitySnapshot) => void>()
    const source = center === 'material' ? createMaterialCenterSource(read) : createQualitySource(read)
    const work = source(new AbortController().signal, publish)
    await vi.waitFor(() => { expect(publish).toHaveBeenCalled() })
    expect(publish.mock.lastCall?.[0].arrivals.state).toBe('loading')
    gate.resolve(undefined)
    const result = await work
    expect(result.arrivals.state).toBe('ready')
  }
})
it('财务单据不等待逐项目预算成本，未完成的项目不是零预算', async () => {
  const gate = deferred<readonly never[]>()
  const publish = vi.fn<(data: FinanceSnapshot) => void>()
  const work = createFinanceSource({ projects: async () => gate.promise,
    read: async () => ({ items: [], total: 0 }) })(new AbortController().signal, publish)
  await vi.waitFor(() => { expect(publish).toHaveBeenCalledTimes(3) })
  expect(publish.mock.lastCall?.[0]).toMatchObject({ contracts: { state: 'ready' }, projects: { state: 'loading' } })
  gate.resolve([])
  expect((await work).projects.state).toBe('ready')
})
it('采购详情等待时供应商等分区已经发布，完成后再补全详情', async () => {
  const gate = deferred<undefined>()
  const publish = vi.fn<(data: ProcurementDashboardData) => void>()
  const work = createDashboardSource(async (resource) => {
    if (resource === 'purchase-orders/{id}') { await gate.promise; return { id: 1, items: [] } }
    return { items: resource === 'purchase-orders' ? [{ id: 1 }] : [], total: resource === 'purchase-orders' ? 1 : 0 }
  })(new AbortController().signal, publish)
  await vi.waitFor(() => { expect(publish).toHaveBeenCalledTimes(5) })
  expect(publish.mock.lastCall?.[0].suppliers?.state).toBe('ready')
  expect(publish.mock.lastCall?.[0].details).toBeUndefined()
  gate.resolve(undefined); await work
  expect(publish.mock.lastCall?.[0].details?.state).toBe('ready')
})
it('切页取消后慢来源不能再次发布到旧页面', async () => {
  const gate = deferred<undefined>(), controller = new AbortController(), publish = vi.fn()
  const work = createQualitySource(async () => { await gate.promise; return { items: [], total: 0 } })(controller.signal, publish)
  const rejected = expect(work).rejects.toThrow()
  controller.abort(); gate.resolve(undefined)
  await rejected
  expect(publish).not.toHaveBeenCalled()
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
