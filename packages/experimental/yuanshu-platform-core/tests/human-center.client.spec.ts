/** 人力中心视图模型：按生命周期概览展示员工结构、司龄与最近变更。 */
import { expect, it } from 'vitest'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'

it('从同一概览生成统计、结构、司龄及最近事件', () => {
  const board = humanBoard({
    stages: [{ status: 'PROBATION', count: 7 }, { status: 'REGULAR', count: 33 }],
    metrics: { 'contract-due-60': 2 },
    lifecycle: {
      recent_hires: 7, probation_losses: 0,
      tenure: [{ status: 'under-1', count: 9 }, { status: '1-3', count: 31 }],
      events: [{ id: 1, employee_id: 8, status: 'PROBATION', event_date: '2026-12-01' },
        { id: 2, employee_id: 8, status: 'REGULAR', event_date: '2026-12-01' }],
    },
  })
  expect(board.cards.find(card => card.label === '全部在职')?.value).toBe('40')
  expect(board.cards.find(card => card.label === '合同 60 天内到期')?.value).toBe('2')
  expect(board.workforce?.find(point => point.label === '正式在职')?.count).toBe(33)
  expect(board.tenure?.find(point => point.label === '不足 1 年')?.count).toBe(9)
  expect(board.events).toHaveLength(1)
  expect(board.events?.[0]?.status).toBe('正式在职')
  expect(board.eventTrend).toEqual([{ date: '2026-12-01', count: 1 }])
})

it('概览缺失时不给出编造的人员数值和图表', () => {
  const board = humanBoard(undefined)
  expect(board.cards.every(card => card.value === undefined)).toBe(true)
  expect(board.workforce).toBeUndefined()
  expect(board.tenure).toBeUndefined()
  expect(board.events).toBeUndefined()
  expect(board.eventTrend).toBeUndefined()
})
