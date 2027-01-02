/** 公共中心数据层测试：同源路径、鉴权头、解析、独立降级与身份切换丢弃旧数据，不访问真实网络。 */
import { describe, expect, it, vi } from 'vitest'
import { createLiveMyWorkSource } from '../src/client/my-work-source.ts'
import { createLiveWorkCalendarReportSource } from '../src/client/work-calendar-report-source.ts'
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
    '/yuanshu-workbench/workbench/briefing': json({
      code: 200,
      data: {
        greeting: '上午好',
        kpis: [{ label: '今日待办', value: 3 }, { label: '无效项', value: null }],
        today: [{ title: '今日待办', detail: '3 项待处理' }, '检查样件状态'],
        exceptions: [{ title: '交付延期', detail: '样机联调计划已延期' }],
      },
    }),
    '/yuanshu-workbench/workbench/decision-queue': json({
      code: 200,
      data: {
        items: [{
          domain: 'procurement', title: 'AR-2026-0013 待检待入库', severity: 'high', deadline: '2026-12-24',
          recommendation: '核验到货数量并完成检验入库', evidence: ['到货物料尚未完成检验与入库'],
          workbench: 'procurement', record_code: 'AR-2026-0013',
        }],
      },
    }),
    '/yuanshu-workbench/workbench/home': json({
      code: 200,
      data: {
        workbench: { name: '项目工作台' },
        metrics: { my_open_tasks: 2, my_overdue_tasks: 1, open_risks: 1, high_risks: 1 },
        risks: [{ id: 7, title: '交付延期风险', risk_code: 'R-001', project_name: 'EP220501', handler_name: '张工', deadline: '2026-12-22', status: 'open' }],
        my_tasks: [{ id: 8, name: '确认计划', project_name: 'EP220501', owner_name: '李工' }],
        milestones: [{ id: 1, name: 'M1 样机验证', project_name: 'EP220501', plan_date: '2026-12-25', status: 'pending' }],
        data_scope: { scope_type: 'department' },
      },
    }),
    '/yuanshu-workbench/home?section=project-operations&count=1': json({ total: 20 }),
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
    expect(snapshot.briefing.state).toBe('denied')
    expect(snapshot.decisions.state).toBe('denied')
    expect(snapshot.home.state).toBe('denied')
    expect(snapshot.projectTotal.state).toBe('denied')
    expect(snapshot.dailyReport.state).toBe('denied')
    expect(snapshot.weeklyReport.state).toBe('denied')
  })

  it('按同源 REST 路径携带鉴权头读取并解析真实字段', async () => {
    const responses = myWorkResponses()
    const { fetchImpl, calls } = fakeFetch(url => responses[url] ?? json({}, 404))
    const source = createLiveMyWorkSource({ fetch: fetchImpl, storage: authStorage(), ...fixedToday })
    const snapshot = await source.load(new AbortController().signal)
    expect(calls.map(call => call.url)).toEqual([
      '/yuanshu-workbench/identity/profile',
      '/yuanshu-workbench/workbench/briefing',
      '/yuanshu-workbench/workbench/decision-queue',
      '/yuanshu-workbench/workbench/home',
      '/yuanshu-workbench/home?section=project-operations&count=1',
      '/yuanshu-workbench/daily-reports/calendar?month=2026-12',
      '/yuanshu-workbench/daily-reports/calendar?month=2026-11',
      '/yuanshu-workbench/weekly-reports?period_start=2026-12-28',
      '/yuanshu-workbench/weekly-reports?period_start=2026-12-21',
      '/yuanshu-workbench/daily-reports/2026-12-29',
    ])
    expect(calls.every(call => call.method === 'GET')).toBe(true)
    expect(calls[0]?.headers).toEqual({ authorization: 'Bearer token-1', 'X-Active-Tenant': '100' })
    expect(snapshot.profile.state === 'ready' && snapshot.profile.data.roles[0]?.projectCount).toBe(2)
    expect(snapshot.profile.state === 'ready' && snapshot.profile.data.capabilities).toEqual(['workbench', '项目管理'])
    expect(snapshot.briefing.state === 'ready' && snapshot.briefing.data.kpis).toEqual([{ label: '今日待办', value: '3' }])
    expect(snapshot.briefing.state === 'ready' && snapshot.briefing.data.today).toHaveLength(2)
    expect(snapshot.decisions.state === 'ready' && snapshot.decisions.data.items[0]?.title).toBe('AR-2026-0013 待检待入库')
    expect(snapshot.decisions.state === 'ready' && snapshot.decisions.data.items[0]?.evidence).toBe('到货物料尚未完成检验与入库')
    expect(snapshot.home.state === 'ready' && snapshot.home.data.items).toHaveLength(2)
    expect(snapshot.home.state === 'ready' && snapshot.home.data.milestones[0]).toEqual({ title: 'M1 样机验证', detail: 'EP220501 · 2026-12-25', date: '2026-12-25' })
    expect(snapshot.home.state === 'ready' && snapshot.home.data.metrics.my_overdue_tasks).toBe(1)
    expect(snapshot.projectTotal).toEqual({ state: 'ready', data: 20 })
    expect(snapshot.dailyReport.state === 'ready' && snapshot.dailyReport.data.report?.completedWork).toBe('完成我的工作日报接入')
    expect(snapshot.weeklyReport.state === 'ready'
      && snapshot.weeklyReport.data.weeks[1]?.report?.progressSummary).toBe('完成工作台改造')
  })

  it('单个来源 401、500 或非法响应只降级对应区域', async () => {
    const responses = myWorkResponses()
    const { fetchImpl } = fakeFetch((url) => {
      if (url === '/yuanshu-workbench/identity/profile') return json({}, 401)
      if (url === '/yuanshu-workbench/workbench/briefing') return json({}, 500)
      if (url === '/yuanshu-workbench/workbench/decision-queue') return json({ code: 200, data: { items: 'bad' } })
      return responses[url] ?? json({}, 404)
    })
    const source = createLiveMyWorkSource({ fetch: fetchImpl, storage: authStorage(), ...fixedToday })
    const snapshot = await source.load(new AbortController().signal)
    expect(snapshot.profile).toEqual({ state: 'denied' })
    expect(snapshot.briefing).toEqual({ state: 'failure' })
    expect(snapshot.decisions).toEqual({ state: 'failure' })
    expect(snapshot.home.state).toBe('ready')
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
    expect(snapshot.decisions).toEqual({ state: 'denied' })
    expect(snapshot.home).toEqual({ state: 'denied' })
    expect(snapshot.projectTotal).toEqual({ state: 'denied' })
    expect(snapshot.dailyReport).toEqual({ state: 'denied' })
    expect(snapshot.weeklyReport).toEqual({ state: 'denied' })
  })

  it('未启用经营工作台与项目工作台时不请求对应投影并保持来源受限', async () => {
    const responses = myWorkResponses()
    const { fetchImpl, calls } = fakeFetch(url => responses[url] ?? json({}, 404))
    const snapshot = await createLiveMyWorkSource({
      fetch: fetchImpl, storage: authStorage(), ...fixedToday,
      executiveWorkbench: false, projectTotal: false,
    }).load(new AbortController().signal)
    expect(calls.map(call => call.url)).toEqual([
      '/yuanshu-workbench/identity/profile',
      '/yuanshu-workbench/daily-reports/calendar?month=2026-12',
      '/yuanshu-workbench/daily-reports/calendar?month=2026-11',
      '/yuanshu-workbench/weekly-reports?period_start=2026-12-28',
      '/yuanshu-workbench/weekly-reports?period_start=2026-12-21',
      '/yuanshu-workbench/daily-reports/2026-12-29',
    ])
    expect(snapshot.profile.state).toBe('ready')
    expect(snapshot.briefing).toEqual({ state: 'denied' })
    expect(snapshot.decisions).toEqual({ state: 'denied' })
    expect(snapshot.home).toEqual({ state: 'denied' })
    expect(snapshot.projectTotal).toEqual({ state: 'denied' })
    expect(snapshot.dailyReport.state).toBe('ready')
    expect(snapshot.weeklyReport.state).toBe('ready')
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

describe('工作日历提交状态数据层', () => {
  it('按可见月份与自然周聚合日报周报状态，失败区间不标记为未提交', async () => {
    const responses = myWorkResponses()
    const { fetchImpl } = fakeFetch((url) => {
      if (url === '/yuanshu-workbench/weekly-reports?period_start=2026-12-07') return json({}, 500)
      return responses[url] ?? json({}, 404)
    })
    const source = createLiveWorkCalendarReportSource({ fetch: fetchImpl, storage: authStorage() })
    const state = await source.load(['2026-12', '2026-11'], ['2026-12-28', '2026-12-21', '2026-12-07'], new AbortController().signal)
    expect(state.months).toEqual(['2026-12', '2026-11'])
    expect(state.days['2026-12-29']).toBe('submitted')
    expect(state.weeks['2026-12-28']).toBe('missing')
    expect(state.weeks['2026-12-21']).toBe('submitted')
    expect(state.weeks['2026-12-07']).toBeUndefined()
  })
})
