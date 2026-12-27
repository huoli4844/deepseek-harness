// @vitest-environment jsdom
/** 人力单据资源概览数据源与视图模型：路径、解析、指标翻译与状态分布。 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { fetchHrResourceOverview } from '../src/client/modules/human-center/hr-resource-overview-source.ts'
import { hrResourceOverviewMetrics, hrResourceOverviewStages } from '../src/client/modules/human-center/hr-resource-overview-viewmodel.ts'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

beforeEach(() => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
})

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('读取资源概览并只保留合法指标与状态分布', async () => {
  const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({
    code: 200,
    data: {
      metrics: { total: 3, cycle_days: null, invalid: 'x' },
      stages: [{ status: 'OFFERED', count: 2 }, { status: '', count: 1 }],
    },
  }))
  vi.stubGlobal('fetch', fetcher)
  const overview = await fetchHrResourceOverview('candidates', new AbortController().signal)
  expect(fetcher.mock.calls[0]?.[0]).toBe('/yuanshu-workbench/organization/hr-records/candidates/overview')
  expect(overview).toEqual({
    metrics: [{ key: 'total', value: 3 }, { key: 'cycle_days', value: null }],
    stages: [{ status: 'OFFERED', count: 2 }],
  })
})

it('概览缺少 metrics 或 stages 时报错，未授权保留状态码', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 200, data: { metrics: {} } })))
  await expect(fetchHrResourceOverview('contracts', new AbortController().signal)).rejects.toThrow('资源概览响应无效')
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 403, message: '没有查看此工作台的权限' }, { status: 403 })))
  await expect(fetchHrResourceOverview('members', new AbortController().signal))
    .rejects.toBeInstanceOf(BusinessReadError)
})

it('指标按中文标签展示，空值显示占位符，状态标签来自资源契约', () => {
  const schema: HrResourceSchema = {
    title: '候选人', description: '', statusField: 'status',
    states: ['OFFERED'], statusLabels: { OFFERED: '已发录用' },
    fields: [{ name: 'status', title: '状态', type: 'string', widget: 'select', enumLabels: {} }],
  }
  const overview = {
    metrics: [{ key: 'total', value: 1200 }, { key: 'cycle_days', value: null }, { key: 'unknown_key', value: 4 }],
    stages: [{ status: 'OFFERED', count: 2 }, { status: 'UNKNOWN', count: 1 }],
  }
  expect(hrResourceOverviewMetrics(overview)).toEqual([
    { key: 'total', label: '记录总数', value: '1,200' },
    { key: 'cycle_days', label: '招聘周期（天）', value: '—' },
    { key: 'unknown_key', label: 'unknown_key', value: '4' },
  ])
  expect(hrResourceOverviewStages(overview, schema)).toEqual([
    { key: 'OFFERED', label: '已发录用', count: '2' },
    { key: 'UNKNOWN', label: 'UNKNOWN', count: '1' },
  ])
})
