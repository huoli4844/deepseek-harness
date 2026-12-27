// @vitest-environment jsdom
/** 人力单据概览：分页 total 代表记录数，权限失败与零记录区分。 */
import { afterEach, expect, it, vi } from 'vitest'
import type { HumanRecordCount } from '../src/client/modules/human-center/records-source.ts'
import { fetchHumanRecordCounts } from '../src/client/modules/human-center/records-source.ts'
import { humanRecordItems } from '../src/client/modules/human-center/records-viewmodel.ts'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('使用各类 HR 单据列表的首条分页读取 total', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  const fetcher = vi.fn(async (url: string) => new Response(JSON.stringify({ code: 200,
    data: { items: [], total: url.includes('candidates') ? 5 : 0, page: 1, page_size: 1 } }), { status: 200 }))
  vi.stubGlobal('fetch', fetcher)
  const rows = humanRecordItems(await fetchHumanRecordCounts(new AbortController().signal))
  expect(fetcher).toHaveBeenCalledTimes(8)
  expect(rows[0]).toEqual({ label: '候选人', total: 5, state: 'ready' })
  expect(rows[1]).toEqual({ label: '录用单', total: 0, state: 'ready' })
})

it('权限受限时保留状态，不展示伪造的零记录', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 403 })))
  const rows = humanRecordItems(await fetchHumanRecordCounts(new AbortController().signal))
  expect(rows.every(item => item.state === 'denied' && item.total === undefined)).toBe(true)
})

it('慢单据未返回时其余完整计数已发布，保持原资源顺序', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('candidates')) await gate
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  }))
  const publish = vi.fn<(data: readonly HumanRecordCount[]) => void>()
  const work = fetchHumanRecordCounts(new AbortController().signal, publish)
  await vi.waitFor(() => { expect(publish).toHaveBeenCalledTimes(7) })
  expect(publish.mock.lastCall?.[0][0]?.resource).toBe('offers')
  release(); await work
  expect(publish.mock.lastCall?.[0][0]?.resource).toBe('candidates')
})
