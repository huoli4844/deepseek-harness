/** 项目选择与成本执行率：核对缺失字段不会被推算为零。 */
import { expect, it } from 'vitest'
import type { ProjectCardData } from '../src/client/modules/platform-home/ProjectCardList.tsx'
import { costExecutionRate, projectAmount, selectedProject } from '../src/client/modules/platform-home/project-selection-viewmodel.ts'

const cards: readonly ProjectCardData[] = [
  { code: 'A', name: '甲', stage: 'execution', status: 'active', budgetTotal: 1000, actualTotal: 400 },
  { code: 'B', name: '乙', stage: 'closure', status: 'completed' },
]

it('保持有效选择，失效时回退第一张项目卡', () => {
  expect(selectedProject(cards, 'B')).toMatchObject({ code: 'B' })
  expect(selectedProject(cards, 'missing')).toMatchObject({ code: 'A' })
  expect(selectedProject([], 'A')).toBeUndefined()
})

it('仅在预算和成本可用时计算执行率，缺失金额显示占位', () => {
  const [first, second] = cards
  if (!first || !second) throw new Error('缺少项目测试数据')
  expect(costExecutionRate(first)).toBe(40)
  expect(costExecutionRate(second)).toBeUndefined()
  expect(projectAmount(undefined)).toBe('— — —')
  expect(projectAmount(0)).toBe('¥0')
})
