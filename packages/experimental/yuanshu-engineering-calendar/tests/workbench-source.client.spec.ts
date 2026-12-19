/** 工作台日程数据层测试：同源双路径、鉴权头、分区降级、取消与身份切换丢弃，不访问真实网络。 */
import { afterEach, expect, it, vi } from 'vitest'
import type { CalendarFetch, CalendarFetchResponse } from '../src/client/source.ts'
import { createLiveWorkbenchCalendarSource } from '../src/client/source.ts'

interface FakeStorage extends Pick<Storage, 'getItem'> {
  set(key: string, value: string): void
}

function storage(values: Readonly<Record<string, string>> = {}): FakeStorage {
  const map = new Map<string, string>(Object.entries(values))
  return {
    getItem: key => map.get(key) ?? null,
    set: (key, value) => { map.set(key, value) },
  }
}

function json(body: unknown, status = 200): CalendarFetchResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

const AUTH = { 'workbench-client-token': 'token-1', 'yuanshu-active-tenant': '100' }

afterEach(() => {
  vi.restoreAllMocks()
})

it('缺少登录令牌或租户时不发起请求并返回未登录状态', async () => {
  const fetchImpl = vi.fn<CalendarFetch>()
  for (const values of [{}, { 'workbench-client-token': 'token-1' }, { 'yuanshu-active-tenant': '100' }]) {
    const result = await createLiveWorkbenchCalendarSource({ fetch: fetchImpl, storage: storage(values) })
      .load(new AbortController().signal)
    expect(result).toEqual({ state: 'login-required' })
  }
  expect(fetchImpl).not.toHaveBeenCalled()
})

it('并行读取里程碑与风险任务路径，附带鉴权与租户头并解析真实字段', async () => {
  const calls: { readonly url: string; readonly headers: Readonly<Record<string, string>>; readonly cache: string }[] = []
  const fetchImpl: CalendarFetch = async (url, init) => {
    calls.push({ url, headers: init.headers, cache: init.cache })
    if (url === '/yuanshu-workbench/home?section=calendar') {
      return json({ name: '少仕制造运营工作台', rows: [{ title: 'M1 样机验证', detail: '计划日期 · 2026-12-25 · 责任人 张工' }] })
    }
    return json({
      name: '少仕制造运营工作台',
      rows: [],
      items: [
        {
          kind: 'risk',
          id: 7,
          title: '采购交付延期',
          code: 'R-001',
          project: 'PRJ-007',
          owner: '采购部',
          deadline: '2026-12-22',
          status: 'open',
        },
        { kind: 'task', id: 8, title: '确认备选供应商计划' },
      ],
    })
  }
  const result = await createLiveWorkbenchCalendarSource({ fetch: fetchImpl, storage: storage(AUTH) })
    .load(new AbortController().signal)
  expect(calls.map(call => call.url).sort()).toEqual([
    '/yuanshu-workbench/home?section=assistant',
    '/yuanshu-workbench/home?section=calendar',
  ])
  expect(calls.every(call => call.cache === 'no-store')).toBe(true)
  expect(calls[0]?.headers).toEqual({ authorization: 'Bearer token-1', 'X-Active-Tenant': '100' })
  expect(result).toEqual({
    state: 'ready',
    snapshot: {
      calendar: {
        state: 'ready',
        data: [{ title: 'M1 样机验证', detail: '计划日期 · 2026-12-25 · 责任人 张工' }],
      },
      assistant: {
        state: 'ready',
        data: [
          {
            kind: 'risk',
            id: 7,
            title: '采购交付延期',
            code: 'R-001',
            project: 'PRJ-007',
            owner: '采购部',
            deadline: '2026-12-22',
            status: 'open',
          },
          { kind: 'task', id: 8, title: '确认备选供应商计划' },
        ],
      },
    },
  })
})

interface StatusCase {
  readonly calendar: number
  readonly assistant: number
  readonly expectedCalendar: string
  readonly expectedAssistant: string
}

it('分区按状态码区分未登录、无权限与读取失败，单个分区失败不影响另一分区', async () => {
  const cases: readonly StatusCase[] = [
    { calendar: 401, assistant: 200, expectedCalendar: 'login-required', expectedAssistant: 'ready' },
    { calendar: 200, assistant: 403, expectedCalendar: 'ready', expectedAssistant: 'denied' },
    { calendar: 424, assistant: 403, expectedCalendar: 'denied', expectedAssistant: 'denied' },
    { calendar: 500, assistant: 503, expectedCalendar: 'failure', expectedAssistant: 'failure' },
  ]
  for (const entry of cases) {
    const fetchImpl: CalendarFetch = async (url) => {
      if (url === '/yuanshu-workbench/home?section=calendar') {
        return json(entry.calendar === 200 ? { rows: [{ title: 'M1', detail: '2026-12-25' }] } : {}, entry.calendar)
      }
      return json(entry.assistant === 200 ? { items: [] } : {}, entry.assistant)
    }
    const result = await createLiveWorkbenchCalendarSource({ fetch: fetchImpl, storage: storage(AUTH) })
      .load(new AbortController().signal)
    expect(result.state).toBe('ready')
    if (result.state !== 'ready') continue
    expect(result.snapshot.calendar.state).toBe(entry.expectedCalendar)
    expect(result.snapshot.assistant.state).toBe(entry.expectedAssistant)
  }
})

it('响应结构非法、JSON 解析失败或网络异常时归为对应分区失败，不伪造空数据', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const responses: Record<string, unknown> = {
    calendar: { rows: [{ title: 'M1 样机验证', detail: 7 }] },
    assistant: { items: [{ kind: 'deck', id: 1, title: '非法类别' }] },
  }
  const fetchImpl: CalendarFetch = async url => json(responses[url.endsWith('section=calendar') ? 'calendar' : 'assistant'])
  const invalid = await createLiveWorkbenchCalendarSource({ fetch: fetchImpl, storage: storage(AUTH) })
    .load(new AbortController().signal)
  expect(invalid).toEqual({
    state: 'ready',
    snapshot: { calendar: { state: 'failure' }, assistant: { state: 'failure' } },
  })

  const parseErrorFetch: CalendarFetch = async url => url.endsWith('section=calendar')
    ? { ok: true, status: 200, json: async () => { throw new SyntaxError('invalid json') } }
    : { ok: true, status: 200, json: async () => ({ items: [] }) }
  const parseFailed = await createLiveWorkbenchCalendarSource({ fetch: parseErrorFetch, storage: storage(AUTH) })
    .load(new AbortController().signal)
  expect(parseFailed).toEqual({
    state: 'ready',
    snapshot: { calendar: { state: 'failure' }, assistant: { state: 'ready', data: [] } },
  })

  const offlineFetch: CalendarFetch = async () => { throw new Error('offline') }
  const offline = await createLiveWorkbenchCalendarSource({ fetch: offlineFetch, storage: storage(AUTH) })
    .load(new AbortController().signal)
  expect(offline).toEqual({
    state: 'ready',
    snapshot: { calendar: { state: 'failure' }, assistant: { state: 'failure' } },
  })
  expect(errors).toHaveBeenCalled()
})

it('取消信号在请求前或请求中生效时向上传递取消异常，不伪装成业务失败', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const fetchImpl = vi.fn<CalendarFetch>()
  const preAborted = new AbortController()
  preAborted.abort()
  await expect(createLiveWorkbenchCalendarSource({ fetch: fetchImpl, storage: storage(AUTH) }).load(preAborted.signal))
    .rejects.toBeDefined()
  expect(fetchImpl).not.toHaveBeenCalled()

  const controller = new AbortController()
  const abortingFetch: CalendarFetch = async (_url, init) => {
    controller.abort()
    expect(init.signal.aborted).toBe(true)
    throw new DOMException('aborted', 'AbortError')
  }
  await expect(createLiveWorkbenchCalendarSource({ fetch: abortingFetch, storage: storage(AUTH) }).load(controller.signal))
    .rejects.toBeDefined()
  expect(errors).not.toHaveBeenCalled()
})

it('请求结束前登录令牌或租户切换时丢弃迟到响应并返回 stale', async () => {
  const tokenStorage = storage(AUTH)
  const tokenFetch: CalendarFetch = async () => {
    tokenStorage.set('workbench-client-token', 'token-2')
    return json({ rows: [], items: [] })
  }
  expect(await createLiveWorkbenchCalendarSource({ fetch: tokenFetch, storage: tokenStorage }).load(new AbortController().signal))
    .toEqual({ state: 'stale' })

  const tenantStorage = storage(AUTH)
  const tenantFetch: CalendarFetch = async () => {
    tenantStorage.set('yuanshu-active-tenant', '200')
    return json({ rows: [], items: [] })
  }
  expect(await createLiveWorkbenchCalendarSource({ fetch: tenantFetch, storage: tenantStorage }).load(new AbortController().signal))
    .toEqual({ state: 'stale' })

  const errorStorage = storage(AUTH)
  const failingFetch: CalendarFetch = async () => {
    errorStorage.set('yuanshu-active-tenant', '200')
    throw new Error('offline')
  }
  expect(await createLiveWorkbenchCalendarSource({ fetch: failingFetch, storage: errorStorage }).load(new AbortController().signal))
    .toEqual({ state: 'stale' })
})
