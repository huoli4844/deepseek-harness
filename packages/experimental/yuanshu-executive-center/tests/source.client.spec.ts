/** 经营工作台数据层测试：同源路径、鉴权头、解析与独立降级，不访问真实网络。 */
import { afterEach, expect, it, vi } from 'vitest'
import type { ExecutiveFetch, ExecutiveFetchResponse } from '../src/client/source.ts'
import { createLiveExecutiveSource } from '../src/client/source.ts'

interface FakeCall {
  readonly url: string
  readonly headers: Readonly<Record<string, string>>
}

function json(body: unknown, status = 200): ExecutiveFetchResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function storage(values: Readonly<Record<string, string>>): Pick<Storage, 'getItem'> {
  return { getItem: key => values[key] ?? null }
}

const AUTH = storage({ 'workbench-client-token': 'token-1', 'yuanshu-active-tenant': '100' })
const APPROVAL_TASKS_URL = '/yuanshu-workbench/data-query?path=%2Fapi%2Fv1%2Fdag%2Fapproval-tasks&page=1&page_size=50&limit=50'
const HUMAN_TASKS_URL = '/yuanshu-workbench/data-query?path=%2Fapi%2Fv1%2Fdag%2Fhuman-tasks&page=1&page_size=50&limit=50'

function fullResponses(): Readonly<Record<string, ExecutiveFetchResponse>> {
  return {
    '/yuanshu-workbench/identity/profile': json({
      code: 200,
      data: {
        active_roles: [{
          code: 'executive',
          name: '总经理',
          data_scope: {
            scope_type: 'company',
            department: '公司管理层',
            focus_scope: { project_codes: ['EP220501'], project_count: 1 },
          },
        }],
        visible_capabilities: ['workbench', { name: '项目管理' }],
        workbench: { name: '经营工作台' },
        tenant: { name: '少仕' },
      },
    }),
    '/yuanshu-workbench/home?section=dashboard': json({
      name: '经营工作台',
      rows: [{ title: '今日待办', detail: '3' }],
      items: [],
    }),
    '/yuanshu-workbench/home?section=priorities': json({
      name: '',
      rows: [{ title: '事项一', detail: '摘要' }],
      items: [],
    }),
    '/yuanshu-workbench/home?section=assistant': json({
      name: '',
      rows: [],
      items: [{ kind: 'risk', id: 7, title: '风险一', code: 'R-1' }, { kind: 'task', id: 8, title: '任务一' }],
    }),
    '/yuanshu-workbench/home?section=project-operations': json({
      name: '',
      rows: [],
      items: [],
      projects: [{ code: 'P1', name: '项目一', stage: 'execution', status: 'active', riskLevel: 'high' }],
      metrics: { total: 1, active: 1, riskHigh: 1, budgetTotal: 100 },
    }),
    '/yuanshu-workbench/header-metrics?section=finance': json({
      finance: { projectCount: 2, contractAmount: 1000, grossMarginRate: 10 },
    }),
    '/yuanshu-workbench/business-analysis': json({
      supplierRecords: 3,
      pendingSuppliers: 1,
      salesMonths: [{ month: '2026-11', amount: 100 }],
    }),
    [APPROVAL_TASKS_URL]: json({
      data: {
        total: 2,
        items: [
          { id: 101, title: '采购付款审批', CompletedAt: null, node_label: '财务复核', execution_id: 'EX-101', status: 'pending', CreatedAt: '2026-12-19T02:00:00Z', expires_at: '2026-12-20T02:00:00Z', approver: '财务负责人' },
          { id: 102, title: '已完成审批', CompletedAt: '2026-12-19T03:00:00Z' },
        ],
      },
    }),
    [HUMAN_TASKS_URL]: json({
      data: {
        total: 1,
        items: [{ id: 201, question: '确认样件验收结论', node_label: '项目经理确认', execution_id: 'EX-201' }],
      },
    }),
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

it('缺少登录令牌或租户时不发起请求，所有来源保持权限受限', async () => {
  const fetchImpl = vi.fn<ExecutiveFetch>()
  const source = createLiveExecutiveSource({ fetch: fetchImpl, storage: storage({}) })
  const snapshot = await source.load(new AbortController().signal)
  expect(fetchImpl).not.toHaveBeenCalled()
  expect(snapshot.profile.state).toBe('denied')
  expect(snapshot.finance.state).toBe('denied')
  expect(snapshot.overview.state).toBe('denied')
})

it('按同源路径读取并附带鉴权头，解析真实字段', async () => {
  const responses = fullResponses()
  const calls: FakeCall[] = []
  const fetchImpl: ExecutiveFetch = async (url, init) => {
    calls.push({ url, headers: init.headers })
    return responses[url] ?? json({}, 404)
  }
  const snapshot = await createLiveExecutiveSource({ fetch: fetchImpl, storage: AUTH }).load(new AbortController().signal)
  expect(calls.map(call => call.url)).toEqual([
    '/yuanshu-workbench/identity/profile',
    '/yuanshu-workbench/home?section=dashboard',
    '/yuanshu-workbench/home?section=priorities',
    '/yuanshu-workbench/home?section=assistant',
    '/yuanshu-workbench/home?section=project-operations',
    '/yuanshu-workbench/header-metrics?section=finance',
    '/yuanshu-workbench/business-analysis',
    APPROVAL_TASKS_URL,
    HUMAN_TASKS_URL,
  ])
  expect(calls[0]?.headers).toEqual({ authorization: 'Bearer token-1', 'X-Active-Tenant': '100' })
  expect(snapshot.profile.state).toBe('ready')
  if (snapshot.profile.state === 'ready') {
    expect(snapshot.profile.data.workbenchName).toBe('经营工作台')
    expect(snapshot.profile.data.roles[0]?.projectCount).toBe(1)
    expect(snapshot.profile.data.capabilities).toEqual(['workbench', '项目管理'])
  }
  expect(snapshot.briefing.state === 'ready' && snapshot.briefing.data.rows).toHaveLength(1)
  expect(snapshot.assistant.state === 'ready' && snapshot.assistant.data.items).toHaveLength(2)
  expect(snapshot.projectOperations.state === 'ready' && snapshot.projectOperations.data.projects?.[0]?.riskLevel).toBe('high')
  expect(snapshot.finance.state === 'ready' && snapshot.finance.data.contractAmount).toBe(1000)
  expect(snapshot.overview.state === 'ready' && snapshot.overview.data.supplierRecords).toBe(3)
  expect(snapshot.approvals.state).toBe('ready')
  if (snapshot.approvals.state === 'ready') {
    expect(snapshot.approvals.data.items.map(item => item.title)).toEqual(['采购付款审批', '确认样件验收结论'])
    expect(snapshot.approvals.data.items[0]?.kind).toBe('approval')
    expect(snapshot.approvals.data.items[0]?.approver).toBe('财务负责人')
  }
  expect(snapshot.loadedAt).toBeGreaterThan(0)
})

it('单个来源 401 或 500 只降级对应区域，其他区域保持可读', async () => {
  const responses = fullResponses()
  const fetchImpl: ExecutiveFetch = async (url) => {
    if (url === '/yuanshu-workbench/identity/profile') return json({}, 401)
    if (url === '/yuanshu-workbench/home?section=dashboard') return json({}, 500)
    if (url === '/yuanshu-workbench/header-metrics?section=finance') return json({ finance: {} })
    return responses[url] ?? json({}, 404)
  }
  const snapshot = await createLiveExecutiveSource({ fetch: fetchImpl, storage: AUTH }).load(new AbortController().signal)
  expect(snapshot.profile).toEqual({ state: 'denied' })
  expect(snapshot.briefing).toEqual({ state: 'failure' })
  expect(snapshot.finance).toEqual({ state: 'failure' })
  expect(snapshot.decisions.state).toBe('ready')
  expect(snapshot.assistant.state).toBe('ready')
  expect(snapshot.approvals.state).toBe('ready')
})

it('审批任务无权限时保持受限，不伪造待审批列表', async () => {
  const responses = fullResponses()
  const fetchImpl: ExecutiveFetch = async (url) => {
    if (url === APPROVAL_TASKS_URL || url === HUMAN_TASKS_URL) return json({ error: '当前账号没有该数据的查询权限' }, 403)
    return responses[url] ?? json({}, 404)
  }
  const snapshot = await createLiveExecutiveSource({ fetch: fetchImpl, storage: AUTH }).load(new AbortController().signal)
  expect(snapshot.approvals).toEqual({ state: 'denied' })
  expect(snapshot.profile.state).toBe('ready')
})

it('网络异常记录日志并降级为 failure，不向上抛出', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const fetchImpl: ExecutiveFetch = async () => { throw new Error('offline') }
  const snapshot = await createLiveExecutiveSource({ fetch: fetchImpl, storage: AUTH }).load(new AbortController().signal)
  expect(snapshot.profile).toEqual({ state: 'failure' })
  expect(snapshot.overview).toEqual({ state: 'failure' })
  expect(errors).toHaveBeenCalled()
})

it('请求取消后向上传递取消信号，不伪装成业务失败', async () => {
  const controller = new AbortController()
  const fetchImpl: ExecutiveFetch = async (_url, init) => {
    controller.abort()
    expect(init.signal.aborted).toBe(true)
    throw new DOMException('aborted', 'AbortError')
  }
  await expect(createLiveExecutiveSource({ fetch: fetchImpl, storage: AUTH }).load(controller.signal)).rejects.toThrow()
})
