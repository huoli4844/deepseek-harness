/** 我的工作待办加载缓存测试：概览与待办汇总共享请求，并发调用去重，刷新后失效可重试。 */
import { expect, it, vi } from 'vitest'
import type {
  MyWorkContributionData,
  MyWorkContributionEntry,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { createMyWorkContributionLoader } from '../src/client/my-work-contribution-loader.ts'

function entryWithLoad(
  load: (signal: AbortSignal) => Promise<MyWorkContributionData>,
): MyWorkContributionEntry {
  return {
    id: 'procurement',
    title: '采购待办',
    placement: 'main',
    order: 1,
    items: { panelId: 'yuanshu-procurement-center', openLabel: '打开采购工作台', load },
  }
}

it('同一贡献的并发读取共享一次请求并缓存结果，刷新后重新读取', async () => {
  let calls = 0
  const entry = entryWithLoad(async () => {
    calls += 1
    return { state: 'ready', items: [{ id: 'order:1', title: 'PO-1' }] }
  })
  const loader = createMyWorkContributionLoader()
  const [first, second] = await Promise.all([loader.load(entry), loader.load(entry)])
  expect(calls).toBe(1)
  expect(first.items[0]?.title).toBe('PO-1')
  expect(second.items[0]?.title).toBe('PO-1')
  await loader.load(entry)
  expect(calls).toBe(1)
  loader.invalidate()
  await loader.load(entry)
  expect(calls).toBe(2)
  loader.dispose()
})

it('读取失败返回失败状态，刷新后可重试', async () => {
  let calls = 0
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const entry = entryWithLoad(async () => {
    calls += 1
    if (calls === 1) throw new Error('load failed')
    return { state: 'ready', items: [] }
  })
  const loader = createMyWorkContributionLoader()
  const failed = await loader.load(entry)
  expect(failed.state).toBe('failure')
  expect(failed.items).toEqual([])
  loader.invalidate()
  const retried = await loader.load(entry)
  expect(retried.state).toBe('ready')
  expect(calls).toBe(2)
  warn.mockRestore()
  loader.dispose()
})
