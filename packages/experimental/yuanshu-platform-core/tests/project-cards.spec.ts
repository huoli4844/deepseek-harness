/** 项目卡聚合逻辑：项目档案 + 预算/工时/里程碑汇总的组合，以及失败降级行为。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadProjectCards, loadProjectTotal, summarizeProjectMetrics } from '../src/project-cards.ts'

afterEach(() => { vi.unstubAllGlobals() })

const headers = { authorization: 'Bearer t', accept: 'application/json' }

/** 构造后台通用 JSON 响应。 */
function jsonResponse(payload: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => payload } as unknown as Response
}

/** 模拟宿主按 URL 返回：项目列表与三个子资源。 */
function stubBackend(): ReturnType<typeof vi.fn> {
  return vi.fn(async (input: URL | string) => {
    const url = String(input)
    if (url.includes('/api/v1/apps/shaoshi/projects?')) {
      return jsonResponse({ data: { items: [
        {
          id: 530, code: 'SAZD260902', name: '2026年第三批 90D 制动系统交付', stage: 'execution', status: 'active',
          priority: 'high', risk_level: 'medium', manager_name: '少仕项目管理', start_date: '2026-10-19',
          end_date: '2027-04-05', budget_amount: 349841, contract_amount: 575960, progress_percent: 50,
        },
        { id: 1, name: '缺编码的行不进入卡片' },
      ] } })
    }
    if (url.includes('/budgets')) {
      return jsonResponse({ data: { items: [], summary: { budget_total: 349841, actual_total: 174920 } } })
    }
    if (url.includes('/labor-hours')) {
      return jsonResponse({ data: { items: [], summary: { page_cost: 400, page_hours: 4 }, total: 2 } })
    }
    if (url.includes('/milestones')) {
      return jsonResponse({ data: { items: [
        { id: 1, name: '设计评审通过', plan_date: '2026-11-10', status: 'completed' },
        { id: 2, name: '到货验收', plan_date: '2026-12-01', status: 'pending' },
        { id: 3, name: '最终验收', plan_date: '2027-04-01', status: 'pending' },
      ] } })
    }
    return jsonResponse({ code: 404 }, false, 404)
  })
}

describe('summarizeProjectMetrics 顶端 KPI 聚合', () => {
  it('按项目卡汇总三视角指标：组合、交付节点、成本与资源', () => {
    const metrics = summarizeProjectMetrics([
      {
        code: 'A', name: '项目A', stage: 'execution', status: 'active', riskLevel: 'high',
        budgetTotal: 1000, actualTotal: 800, contractAmount: 1200, progressPercent: 40,
        laborHours: 10, laborCost: 100, milestoneTotal: 3, milestoneDone: 1,
        overdueMilestones: 2, nextMilestone: { name: '到货验收', planDate: '2026-12-01' },
      },
      {
        code: 'B', name: '项目B', stage: 'closure', status: 'completed', riskLevel: 'medium',
        budgetTotal: 3000, actualTotal: 2000, progressPercent: 90,
        laborHours: 30, laborCost: 600, milestoneTotal: 4, milestoneDone: 4,
      },
    ])
    expect(metrics?.total).toBe(2)
    expect(metrics?.active).toBe(1)
    expect(metrics?.completed).toBe(1)
    expect(metrics?.budgetTotal).toBe(4000)
    expect(metrics?.avgBudget).toBe(2000)
    expect(metrics?.riskHigh).toBe(1)
    expect(metrics?.avgProgress).toBe(65)
    expect(metrics?.overdueMilestones).toBe(2)
    expect(metrics?.overdueProjects).toBe(1)
    expect(metrics?.milestoneDone).toBe(5)
    expect(metrics?.milestoneTotal).toBe(7)
    expect(metrics?.laborHours).toBe(40)
    expect(metrics?.laborCost).toBe(700)
    expect(metrics?.contractTotal).toBe(1200)
    expect(metrics?.nextNode).toEqual({ name: '到货验收', planDate: '2026-12-01', project: '项目A' })
  })

  it('空项目列表不产出指标', () => {
    expect(summarizeProjectMetrics([])).toBeUndefined()
  })
})

describe('loadProjectCards 项目卡聚合', () => {
  it('聚合项目档案、预算/成本执行、工时与下一阶段节点', async () => {
    const fetchMock = stubBackend()
    vi.stubGlobal('fetch', fetchMock)
    const cards = await loadProjectCards('https://api.example.com', headers, new AbortController().signal)
    expect(cards).toHaveLength(1)
    const card = cards?.[0]
    expect(card?.code).toBe('SAZD260902')
    expect(card?.endDate).toBe('2027-04-05')
    expect(card?.budgetTotal).toBe(349841)
    expect(card?.actualTotal).toBe(174920)
    expect(card?.laborHours).toBe(4)
    expect(card?.laborCost).toBe(400)
    expect(card?.nextMilestone).toEqual({ name: '到货验收', planDate: '2026-12-01' })
    expect(card?.milestoneDone).toBe(1)
    expect(card?.milestoneTotal).toBe(3)
  })

  it('项目列表接口失败时返回 undefined，让客户端回退 MCP 名称状态行', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ code: 403 }, false, 403)))
    const cards = await loadProjectCards('https://api.example.com', headers, new AbortController().signal)
    expect(cards).toBeUndefined()
  })

  it('徽标计数读取项目列表 total，接口失败时返回 undefined', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ data: { items: [{}], total: 5 } })))
    const total = await loadProjectTotal('https://api.example.com', headers, new AbortController().signal)
    expect(total).toBe(5)
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ code: 403 }, false, 403)))
    const failed = await loadProjectTotal('https://api.example.com', headers, new AbortController().signal)
    expect(failed).toBeUndefined()
  })

  it('单个项目子资源失败只降级对应字段，不阻断其余卡片', async () => {
    const fetchMock = vi.fn(async (input: URL | string) => {
      const url = String(input)
      if (url.includes('/api/v1/apps/shaoshi/projects?')) {
        return jsonResponse({ data: { items: [
          { id: 2, code: 'OK001', name: '正常项目', stage: 'initiation', status: 'draft' },
        ] } })
      }
      // 预算接口 403，工时与里程碑正常返回。
      if (url.includes('/budgets')) return jsonResponse({ code: 403 }, false, 403)
      if (url.includes('/labor-hours')) return jsonResponse({ data: { summary: { page_hours: 6, page_cost: 600 } } })
      return jsonResponse({ data: { items: [] } })
    })
    vi.stubGlobal('fetch', fetchMock)
    const cards = await loadProjectCards('https://api.example.com', headers, new AbortController().signal)
    expect(cards).toHaveLength(1)
    expect(cards?.[0]?.budgetTotal).toBeUndefined()
    expect(cards?.[0]?.laborHours).toBe(6)
    expect(cards?.[0]?.nextMilestone).toBeUndefined()
  })
})

it('基础项目卡首屏不等待逐项目预算工时里程碑', async () => {
  const request = stubBackend()
  vi.stubGlobal('fetch', request)
  const cards = await loadProjectCards('https://test.invalid', headers, new AbortController().signal, 20, false)
  expect(cards?.[0]?.code).toBe('SAZD260902')
  expect(cards?.[0]?.budgetTotal).toBeUndefined()
  expect(request).toHaveBeenCalledTimes(1)
})
