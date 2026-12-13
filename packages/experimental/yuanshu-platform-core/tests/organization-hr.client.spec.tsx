// @vitest-environment jsdom
/** 人力概览卡片验证：真实指标映射、缺失占位和组织代理路由。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HumanMetrics } from '../src/client/modules/human-center/HumanMetrics.tsx'
import { fetchHrLifecycleOverview } from '../src/client/modules/human-center/lifecycle-source.ts'
import { buildHrMetricCards } from '../src/client/modules/human-center/lifecycle-viewmodel.ts'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

it('只读取员工生命周期概览，并保留返回的业务数据', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  const fetcher = vi.fn(async (_url: string) => new Response(JSON.stringify({ code: 200, data: {
    stages: [{ status: 'REGULAR', count: 1 }], metrics: { 'changes-month': 2 },
  } }), { status: 200 }))
  vi.stubGlobal('fetch', fetcher)
  const data = await fetchHrLifecycleOverview(new AbortController().signal)
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(fetcher.mock.calls[0]?.[0]).toBe('/yuanshu-workbench/organization/hr-overview/lifecycle')
  expect(buildHrMetricCards(data).find(card => card.label === '本月异动')?.value).toBe('2')
})

it('按员工生命周期概览的阶段、指标与流失口径展示卡片', () => {
  const cards = buildHrMetricCards({
    stages: [{ status: 'PROBATION', count: 7 }, { status: 'REGULAR', count: 33 },
      { status: 'PENDING_ONBOARD', count: 0 }, { status: 'CHANGING', count: 0 }, { status: 'RESIGNING', count: 0 }],
    metrics: { 'departures-month': 0, 'probation-due-month': 0, 'probation-overdue': 0,
      'contract-due-60': 0, 'changes-month': 4 },
    lifecycle: { recent_hires: 7, probation_losses: 0 },
  })
  expect(cards.find(card => card.label === '全部在职')?.value).toBe('40')
  expect(cards.find(card => card.label === '试用期')?.value).toBe('7')
  expect(cards.find(card => card.label === '试用期流失率')?.value).toBe('0.0%')
  expect(cards.find(card => card.label === '合同 60 天内到期')?.value).toBe('0')
  expect(cards.find(card => card.label === '本月异动')?.value).toBe('4')
  render(<HumanMetrics cards={cards} />)
  expect(screen.getByText('全部在职')).toBeTruthy()
  expect(screen.queryByText('—')).toBeNull()
})

it('接口缺少数据时保持占位，不把账号启用人数代入员工阶段', () => {
  const cards = buildHrMetricCards({})
  expect(cards.every(card => card.value === undefined)).toBe(true)
  render(<HumanMetrics cards={cards} />)
  expect(screen.getAllByText('—')).toHaveLength(13)
})
