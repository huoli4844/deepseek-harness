/** 任务与待办数据层测试：同源路径、鉴权校验、响应解析、取消与身份切换丢弃，不访问真实网络。 */
import { afterEach, expect, it, vi } from 'vitest'
import type { TasksFetch, TasksFetchResponse } from '../src/client/source.ts'
import { createLiveWorkbenchTasksSource } from '../src/client/source.ts'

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

function json(body: unknown, status = 200): TasksFetchResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

const AUTH = { 'workbench-client-token': 'token-1', 'yuanshu-active-tenant': '100' }

afterEach(() => {
  vi.restoreAllMocks()
})

it('缺少登录令牌或租户时不发起请求并返回未登录状态', async () => {
  const fetchImpl = vi.fn<TasksFetch>()
  for (const values of [{}, { 'workbench-client-token': 'token-1' }, { 'yuanshu-active-tenant': '100' }]) {
    const result = await createLiveWorkbenchTasksSource({ fetch: fetchImpl, storage: storage(values) })
      .load(new AbortController().signal)
    expect(result).toEqual({ state: 'login-required' })
  }
  expect(fetchImpl).not.toHaveBeenCalled()
})

it('按同源岗位投影路径读取并附带鉴权与租户头，解析真实字段', async () => {
  const calls: { readonly url: string; readonly headers: Readonly<Record<string, string>>; readonly cache: string }[] = []
  const fetchImpl: TasksFetch = async (url, init) => {
    calls.push({ url, headers: init.headers, cache: init.cache })
    return json({
      name: '少仕制造运营工作台',
      employee: { tenantId: '100', userId: 7 },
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
  const result = await createLiveWorkbenchTasksSource({ fetch: fetchImpl, storage: storage(AUTH) })
    .load(new AbortController().signal)
  expect(calls).toEqual([{
    url: '/yuanshu-workbench/home?section=assistant',
    headers: { authorization: 'Bearer token-1', 'X-Active-Tenant': '100' },
    cache: 'no-store',
  }])
  expect(result).toEqual({
    state: 'ready',
    snapshot: {
      name: '少仕制造运营工作台',
      employee: { tenantId: '100', userId: 7 },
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
    },
  })
})

it('按状态码区分未登录、无权限与读取失败', async () => {
  const cases: readonly { readonly status: number; readonly expected: string }[] = [
    { status: 401, expected: 'login-required' },
    { status: 403, expected: 'denied' },
    { status: 424, expected: 'denied' },
    { status: 500, expected: 'failure' },
  ]
  for (const entry of cases) {
    const fetchImpl: TasksFetch = async () => json({}, entry.status)
    const result = await createLiveWorkbenchTasksSource({ fetch: fetchImpl, storage: storage(AUTH) })
      .load(new AbortController().signal)
    expect(result).toEqual({ state: entry.expected })
  }
})

it('响应结构非法或 JSON 解析失败时归为读取失败，不伪造空快照', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const invalidBodies: readonly unknown[] = [
    {},
    { name: '少仕制造运营工作台', rows: [] },
    { name: '少仕制造运营工作台', items: [{ kind: 'unknown', id: 1, title: '非法类别' }] },
    { name: '少仕制造运营工作台', items: [{ kind: 'task', id: 0, title: '非法编号' }] },
  ]
  for (const body of invalidBodies) {
    const fetchImpl: TasksFetch = async () => json(body)
    const result = await createLiveWorkbenchTasksSource({ fetch: fetchImpl, storage: storage(AUTH) })
      .load(new AbortController().signal)
    expect(result).toEqual({ state: 'failure' })
  }
  const parseErrorFetch: TasksFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => { throw new SyntaxError('invalid json') },
  })
  const result = await createLiveWorkbenchTasksSource({ fetch: parseErrorFetch, storage: storage(AUTH) })
    .load(new AbortController().signal)
  expect(result).toEqual({ state: 'failure' })
  expect(errors).toHaveBeenCalled()
})

it('网络异常记录日志并降级为读取失败', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const fetchImpl: TasksFetch = async () => { throw new Error('offline') }
  const result = await createLiveWorkbenchTasksSource({ fetch: fetchImpl, storage: storage(AUTH) })
    .load(new AbortController().signal)
  expect(result).toEqual({ state: 'failure' })
  expect(errors).toHaveBeenCalled()
})

it('取消信号在请求前或请求中生效时向上传递取消异常，不伪装成业务失败', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const fetchImpl = vi.fn<TasksFetch>()
  const preAborted = new AbortController()
  preAborted.abort()
  await expect(createLiveWorkbenchTasksSource({ fetch: fetchImpl, storage: storage(AUTH) }).load(preAborted.signal))
    .rejects.toBeDefined()
  expect(fetchImpl).not.toHaveBeenCalled()

  const controller = new AbortController()
  const abortingFetch: TasksFetch = async (_url, init) => {
    controller.abort()
    expect(init.signal.aborted).toBe(true)
    throw new DOMException('aborted', 'AbortError')
  }
  await expect(createLiveWorkbenchTasksSource({ fetch: abortingFetch, storage: storage(AUTH) }).load(controller.signal))
    .rejects.toBeDefined()
  expect(errors).not.toHaveBeenCalled()
})

it('请求结束前登录令牌或租户切换时丢弃迟到响应并返回 stale', async () => {
  const tokenStorage = storage(AUTH)
  const tokenFetch: TasksFetch = async () => {
    tokenStorage.set('workbench-client-token', 'token-2')
    return json({ name: '', items: [{ kind: 'task', id: 1, title: '迟到任务' }] })
  }
  expect(await createLiveWorkbenchTasksSource({ fetch: tokenFetch, storage: tokenStorage }).load(new AbortController().signal))
    .toEqual({ state: 'stale' })

  const tenantStorage = storage(AUTH)
  const tenantFetch: TasksFetch = async () => {
    tenantStorage.set('yuanshu-active-tenant', '200')
    return json({ name: '', items: [] })
  }
  expect(await createLiveWorkbenchTasksSource({ fetch: tenantFetch, storage: tenantStorage }).load(new AbortController().signal))
    .toEqual({ state: 'stale' })

  const errorStorage = storage(AUTH)
  const failingFetch: TasksFetch = async () => {
    errorStorage.set('yuanshu-active-tenant', '200')
    throw new Error('offline')
  }
  expect(await createLiveWorkbenchTasksSource({ fetch: failingFetch, storage: errorStorage }).load(new AbortController().signal))
    .toEqual({ state: 'stale' })
})
