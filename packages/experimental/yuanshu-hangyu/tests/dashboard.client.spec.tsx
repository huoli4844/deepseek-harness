// @vitest-environment jsdom
/** 验证原型页面经过宿主数据加载后接收快照，协作页保持静态。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HangyuDataFrame } from '../src/client/HangyuDataFrame.tsx'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const costData = {
  dataset_code: 'hangyu-cost-prototype', dataset_version: 1, data_kind: 'simulation',
  orders: [{ id: 'HY-TEST-001' }], customers: { C1: { name: '客户' } },
  products: { P1: { name: '产品' } }, plants: { XC: { name: '六安' } },
  steps: {}, unavailable_fields: [],
}

const manufacturingData = {
  dataset_code: 'hangyu-manufacturing-prototype', dataset_version: 1,
  counts: { orders: 1 }, orders: [{ code: 'HY-TEST-001' }], events: [],
}

const scenarioDomains = ['orders', 'work-orders', 'operations', 'equipment', 'materials',
  'workstations', 'bins', 'rules', 'knowledge', 'ontology', 'schedule', 'process-draft',
  'events', 'actions', 'metrics']
const scenarioData = { dataset_code: 'hangyu-manufacturing-prototype', dataset_version: 1,
  data_kind: 'simulation', as_of_at: '2026-12-07T00:00:00+08:00',
  items: scenarioDomains.map(domain => ({ domain, source_sha256: 'test', payload: {} })) }
const projectedScenarios = scenarioData.items.map(item => ({
  dataset_code: scenarioData.dataset_code, dataset_version: scenarioData.dataset_version,
  data_kind: scenarioData.data_kind, as_of_at: scenarioData.as_of_at, ...item,
}))

function manufacturingFetch(input: RequestInfo | URL): Promise<Response> {
  return Promise.resolve(Response.json(requestPath(input).includes('/manufacturing/scenarios?')
    ? scenarioData : manufacturingData))
}

function requestPath(input: RequestInfo | URL): string {
  return typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url
}

it('经营页加载成本投影后打开原 HTML，并把快照传给隔离页面', async () => {
  const fetcher = vi.fn<typeof fetch>(async () => Response.json(costData))
  vi.stubGlobal('fetch', fetcher)
  render(<HangyuDataFrame view="cost" path="/yuanshu-hangyu/cost/index.html" title="经营分析与决策" />)
  const frame = await screen.findByTitle('经营分析与决策') as HTMLIFrameElement
  expect(frame.getAttribute('src')).toBe('/yuanshu-hangyu/cost/index.html')
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(fetcher).toHaveBeenCalledWith('/yuanshu-hangyu-data/cost/prototype-data', expect.anything())
  const send = vi.spyOn(frame.contentWindow!, 'postMessage')
  fireEvent.load(frame)
  expect(send).toHaveBeenCalledWith({ type: 'hangyu-cost-snapshot', payload: costData }, '*')
})

it('制造页加载概览后打开原 HTML，并把快照传给隔离页面', async () => {
  const fetcher = vi.fn<typeof fetch>(manufacturingFetch)
  vi.stubGlobal('fetch', fetcher)
  render(<HangyuDataFrame view="manufacturing" path="/yuanshu-hangyu/manufacturing/index.html" title="制造运营流程" />)
  const frame = await screen.findByTitle('制造运营流程') as HTMLIFrameElement
  expect(frame.getAttribute('src')).toBe('/yuanshu-hangyu/manufacturing/index.html')
  expect(fetcher).toHaveBeenCalledWith('/yuanshu-hangyu-data/manufacturing/overview', expect.anything())
  const send = vi.spyOn(frame.contentWindow!, 'postMessage')
  fireEvent.load(frame)
  expect(send).toHaveBeenCalledWith({ type: 'hangyu-manufacturing-snapshot',
    payload: manufacturingData, scenarios: projectedScenarios }, '*')
})

it('制造原型请求订单详情时仅从当前隔离页面查询后台并回传', async () => {
  const detail = { order: { code: 'ORD-001' }, work_orders: [{ code: 'WO-001-01' }] }
  const fetcher = vi.fn<typeof fetch>(async input => Response.json(
    requestPath(input).endsWith('/orders/ORD-001') ? detail
      : requestPath(input).includes('/manufacturing/scenarios?') ? scenarioData : manufacturingData,
  ))
  vi.stubGlobal('fetch', fetcher)
  render(<HangyuDataFrame view="manufacturing" path="/yuanshu-hangyu/manufacturing/index.html" title="制造运营流程" />)
  const frame = await screen.findByTitle('制造运营流程') as HTMLIFrameElement
  const send = vi.spyOn(frame.contentWindow!, 'postMessage')
  window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'null',
    data: { type: 'hangyu-manufacturing-order-request', code: 'ORD-001' } }))
  await vi.waitFor(() => { expect(fetcher).toHaveBeenCalledWith(
    '/yuanshu-hangyu-data/manufacturing/orders/ORD-001', expect.anything(),
  ) })
  await vi.waitFor(() => { expect(send).toHaveBeenCalledWith(
    { type: 'hangyu-manufacturing-order-result', code: 'ORD-001', payload: detail }, '*',
  ) })
  window.dispatchEvent(new MessageEvent('message', { source: window, origin: 'null',
    data: { type: 'hangyu-manufacturing-order-request', code: 'ORD-002' } }))
  expect(fetcher).toHaveBeenCalledTimes(3)
})

it('制造原型请求订单档案时通过服务端搜索和分页返回', async () => {
  const page = { items: [{ code: 'ORD-001' }], total: 1, page: 1, page_size: 10 }
  const fetcher = vi.fn<typeof fetch>(async input => Response.json(
    requestPath(input).includes('/manufacturing/orders?') ? page
      : requestPath(input).includes('/manufacturing/scenarios?') ? scenarioData : manufacturingData,
  ))
  vi.stubGlobal('fetch', fetcher)
  render(<HangyuDataFrame view="manufacturing" path="/yuanshu-hangyu/manufacturing/index.html" title="制造运营流程" />)
  const frame = await screen.findByTitle('制造运营流程') as HTMLIFrameElement
  const send = vi.spyOn(frame.contentWindow!, 'postMessage')
  window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'null',
    data: { type: 'hangyu-manufacturing-list-request', page: 1, keyword: 'ORD', sortBy: 'code', sortDir: 'asc' } }))
  await vi.waitFor(() => { expect(fetcher.mock.calls.some(([input]) => requestPath(input)
    .includes('/manufacturing/orders?page=1&page_size=10&sort_by=code&sort_dir=asc&q=ORD'))).toBe(true) })
  await vi.waitFor(() => { expect(send).toHaveBeenCalledWith(
    { type: 'hangyu-manufacturing-list-result', page: 1, keyword: 'ORD', sortBy: 'code', sortDir: 'asc', payload: page }, '*',
  ) })
})
