/** 公共中心数据层测试：同源路径、鉴权头、解析、独立降级与身份切换丢弃旧数据，不访问真实网络。 */
import { describe, expect, it, vi } from 'vitest'
import { createLiveMyWorkSource } from '../src/client/my-work-source.ts'
import type { SourceFetch, SourceFetchInit, SourceFetchResponse } from '../src/client/source-shared.ts'

interface FakeCall {
  readonly url: string
  readonly method: string | undefined
  readonly headers: Readonly<Record<string, string>>
}

function json(body: unknown, status = 200): SourceFetchResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function mutableStorage(values: Record<string, string>): Pick<Storage, 'getItem'> & { values: Record<string, string> } {
  return {
    values,
    getItem: key => values[key] ?? null,
  }
}

function authStorage() {
  return mutableStorage({ 'workbench-client-token': 'token-1', 'yuanshu-active-tenant': '100' })
}

function fakeFetch(handler: (url: string, init: SourceFetchInit) => SourceFetchResponse): { fetchImpl: SourceFetch; calls: FakeCall[] } {
  const calls: FakeCall[] = []
  const fetchImpl: SourceFetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers })
    return handler(url, init)
  }
  return { fetchImpl, calls }
}

function myWorkResponses(): Record<string, SourceFetchResponse> {
  return {
    '/yuanshu-workbench/identity/profile': json({
      code: 200,
      data: {
        active_roles: [{ code: 'project_manager', name: '项目经理', data_scope: { scope_type: 'department', department: '项目管理部', focus_scope: { project_count: 2, project_codes: ['EP220501'] } } }],
        visible_capabilities: ['workbench', { name: '项目管理' }],
        workbench: { name: '项目工作台' },
        tenant: { name: '少仕' },
      },
    }),
    '/yuanshu-workbench/home?section=dashboard': json({ name: '项目工作台', rows: [{ title: '今日待办', detail: '3' }] }),
    '/yuanshu-workbench/home?section=assistant': json({
      name: '项目工作台',
      items: [{ kind: 'risk', id: 7, title: '交付延期风险', code: 'R-001' }, { kind: 'task', id: 8, title: '确认计划' }],
    }),
    '/yuanshu-workbench/home?section=calendar': json({ name: '项目工作台', rows: [{ title: 'M1 样机验证', detail: '2026-12-25' }] }),
    '/yuanshu-workbench/home?section=priorities': json({ name: '采购工作台', rows: [{ title: 'AR-2026-0013 待检待入库', detail: '到货物料尚未完成检验与入库' }] }),
    '/yuanshu-workbench/home?section=project-operations&count=1': json({ total: 20 }),
    '/yuanshu-workbench/home?section=position-operations': json({ name: '采购', rows: [{ title: '生成催货计划', detail: '把延期订单变成带时间点和话术的催货计划。' }] }),
    '/yuanshu-workbench/daily-reports/calendar?month=2026-12': json({
      code: 200,
      data: { month: '2026-12', days: [{ work_date: '2026-12-29', status: 'submitted' }] },
    }),
    '/yuanshu-workbench/daily-reports/calendar?month=2026-11': json({
      code: 200,
      data: { month: '2026-11', days: [] },
    }),
    '/yuanshu-workbench/daily-reports/2026-12-29': json({
      code: 200,
      data: {
        report: {
          work_date: '2026-12-29',
          status: 'submitted',
          completed_work: '完成我的工作日报接入',
          in_progress_work: '开发周报摘要',
          planned_work: '联调工作台投影接口',
          issues_and_risks: null,
          need_support: null,
          submitted_at: '2026-12-29T10:30:00+08:00',
        },
      },
    }),
    '/yuanshu-workbench/weekly-reports?period_start=2026-12-28': json({
      code: 200,
      data: { report: null, labor: { employees: [], total_hours: '0.00' } },
    }),
    '/yuanshu-workbench/weekly-reports?period_start=2026-12-21': json({
      code: 200,
      data: {
        report: {
          period_start: '2026-12-21',
          period_end: '2026-12-27',
          status: 'submitted',
          progress_summary: '完成工作台改造',
          completed_work: '接入日报与周报',
          planned_work: '验证接口',
          issues_and_risks: null,
          need_support: null,
          submitted_at: '2026-12-24T15:56:07+08:00',
        },
        labor: { employees: [], total_hours: '0.00' },
      },
    }),
  }
}

const fixedToday = { today: () => '2026-12-30' }

describe('我的工作数据层', () => {
  it('缺少登录令牌或租户时不发起请求并保持权限受限', async () => {
    const fetchImpl = vi.fn<SourceFetch>()
    const snapshot = await createLiveMyWorkSource({ fetch: fetchImpl, storage: mutableStorage({}) }).load(new AbortController().signal)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(snapshot.profile.state).toBe('denied')
    expect(snapshot.items.state).toBe('denied')
    expect(snapshot.milestones.state).toBe('denied')
    expect(snapshot.decisions.state).toBe('denied')
    expect(snapshot.workflows.state).toBe('denied')
    expect(snapshot.projectTotal.state).toBe('denied')
    expect(snapshot.dailyReport.state).toBe('denied')
    expect(snapshot.weeklyReport.state).toBe('denied')
  })

  it('按同源路径携带鉴权头读取并解析真实字段', async () => {
    const responses = myWorkResponses()
    const { fetchImpl, calls } = fakeFetch(url => responses[url] ?? json({}, 404))
    const source = createLiveMyWorkSource({ fetch: fetchImpl, storage: authStorage(), ...fixedToday })
    const snapshot = await source.load(new AbortController().signal)
    expect(calls.map(call => call.url)).toEqual([
      '/yuanshu-workbench/identity/profile',
      '/yuanshu-workbench/home?section=dashboard',
      '/yuanshu-workbench/home?section=assistant',
      '/yuanshu-workbench/home?section=calendar',
      '/yuanshu-workbench/home?section=priorities',
      '/yuanshu-workbench/home?section=project-operations&count=1',
      '/yuanshu-workbench/daily-reports/calendar?month=2026-12',
      '/yuanshu-workbench/daily-reports/calendar?month=2026-11',
      '/yuanshu-workbench/weekly-reports?period_start=2026-12-28',
      '/yuanshu-workbench/weekly-reports?period_start=2026-12-21',
      '/yuanshu-workbench/home?section=position-operations',
      '/yuanshu-workbench/daily-reports/2026-12-29',
    ])
    expect(calls.every(call => call.method === 'GET')).toBe(true)
    expect(calls[0]?.headers).toEqual({ authorization: 'Bearer token-1', 'X-Active-Tenant': '100' })
    expect(snapshot.profile.state === 'ready' && snapshot.profile.data.roles[0]?.projectCount).toBe(2)
    expect(snapshot.profile.state === 'ready' && snapshot.profile.data.capabilities).toEqual(['workbench', '项目管理'])
    expect(snapshot.briefing.state === 'ready' && snapshot.briefing.data.rows).toHaveLength(1)
    expect(snapshot.items.state === 'ready' && snapshot.items.data.items).toHaveLength(2)
    expect(snapshot.milestones.state === 'ready' && snapshot.milestones.data.rows[0]?.title).toBe('M1 样机验证')
    expect(snapshot.decisions.state === 'ready' && snapshot.decisions.data.rows[0]?.title).toBe('AR-2026-0013 待检待入库')
    expect(snapshot.workflows.state === 'ready' && snapshot.workflows.data.rows[0]?.title).toBe('生成催货计划')
    expect(snapshot.projectTotal).toEqual({ state: 'ready', data: 20 })
    expect(snapshot.dailyReport.state === 'ready' && snapshot.dailyReport.data.report?.completedWork).toBe('完成我的工作日报接入')
    expect(snapshot.weeklyReport.state === 'ready'
      && snapshot.weeklyReport.data.weeks[1]?.report?.progressSummary).toBe('完成工作台改造')
  })

  it('单个来源 401、500 或非法响应只降级对应区域', async () => {
    const responses = myWorkResponses()
    const { fetchImpl } = fakeFetch((url) => {
      if (url === '/yuanshu-workbench/identity/profile') return json({}, 401)
      if (url === '/yuanshu-workbench/home?section=dashboard') return json({}, 500)
      if (url === '/yuanshu-workbench/home?section=assistant') return json({ items: 'bad' })
      return responses[url] ?? json({}, 404)
    })
    const source = createLiveMyWorkSource({ fetch: fetchImpl, storage: authStorage(), ...fixedToday })
    const snapshot = await source.load(new AbortController().signal)
    expect(snapshot.profile).toEqual({ state: 'denied' })
    expect(snapshot.briefing).toEqual({ state: 'failure' })
    expect(snapshot.items).toEqual({ state: 'failure' })
    expect(snapshot.milestones.state).toBe('ready')
    expect(snapshot.dailyReport.state).toBe('ready')
    expect(snapshot.weeklyReport.state).toBe('ready')
  })

  it('请求期间切换账号或租户时丢弃旧身份数据，不返回旧快照', async () => {
    const responses = myWorkResponses()
    const storage = authStorage()
    const { fetchImpl } = fakeFetch((url) => {
      storage.values['workbench-client-token'] = 'token-2'
      return responses[url] ?? json({}, 404)
    })
    const snapshot = await createLiveMyWorkSource({ fetch: fetchImpl, storage, ...fixedToday }).load(new AbortController().signal)
    expect(snapshot.profile).toEqual({ state: 'denied' })
    expect(snapshot.briefing).toEqual({ state: 'denied' })
    expect(snapshot.items).toEqual({ state: 'denied' })
    expect(snapshot.milestones).toEqual({ state: 'denied' })
    expect(snapshot.decisions).toEqual({ state: 'denied' })
    expect(snapshot.workflows).toEqual({ state: 'denied' })
    expect(snapshot.projectTotal).toEqual({ state: 'denied' })
    expect(snapshot.dailyReport).toEqual({ state: 'denied' })
    expect(snapshot.weeklyReport).toEqual({ state: 'denied' })
  })

  it('请求取消后向上传递取消信号，不伪装成业务失败', async () => {
    const controller = new AbortController()
    const fetchImpl: SourceFetch = async (_url, init) => {
      controller.abort()
      expect(init.signal.aborted).toBe(true)
      throw new DOMException('aborted', 'AbortError')
    }
    await expect(createLiveMyWorkSource({ fetch: fetchImpl, storage: authStorage() }).load(controller.signal)).rejects.toThrow()
  })
})
