/** 项目组合总览视图模型：指标推导、优先排序、首页展示上限与缺失状态验证。 */
import { expect, it } from 'vitest'
import type { ProjectHome } from '../src/client/modules/platform-home/project-home-model.ts'
import { PORTFOLIO_PROJECT_LIMIT, projectPortfolioView } from '../src/client/modules/platform-home/project-portfolio-viewmodel.ts'

const baseHome: ProjectHome = { name: '', employee: { tenantId: '3', userId: 42 }, rows: [], items: [] }

it('宿主未返回汇总与项目列表时指标保持缺失占位', () => {
  const view = projectPortfolioView(baseHome)
  expect(view.projectsAvailable).toBe(false)
  expect(view.projects).toEqual([])
  expect(view.projectTotal).toBe(0)
  expect(view.hiddenProjectCount).toBe(0)
  expect(view.metrics.every(item => item.value === undefined && item.status === 'pending')).toBe(true)
  expect(view.attention.find(item => item.key === 'health')?.status).toBe('not-connected')
})

it('宿主汇总缺失时从项目卡推导可核对指标，无法推导的资金字段保持占位', () => {
  const view = projectPortfolioView({
    ...baseHome,
    projects: [
      { code: 'A', name: '项目甲', stage: 'execution', status: 'active', riskLevel: 'high', progressPercent: 40, overdueMilestones: 1 },
      { code: 'B', name: '项目乙', stage: 'design', status: 'completed', riskLevel: 'medium', progressPercent: 60, overdueMilestones: 0 },
    ],
  })
  const metric = (key: string) => view.metrics.find(item => item.key === key)
  expect(metric('total')?.value).toBe('2 个')
  expect(metric('active')?.value).toBe('1 个')
  expect(metric('riskHigh')?.value).toBe('1 个')
  expect(metric('avgProgress')?.value).toBe('50%')
  expect(metric('milestones')?.value).toBeUndefined()
  expect(metric('milestones')?.status).toBe('pending')
  expect(metric('overdueMilestones')?.value).toBe('1 项')
  expect(view.finance.find(item => item.key === 'contractTotal')?.status).toBe('pending')
  expect(view.attention.find(item => item.key === 'riskMedium')?.value).toBe('1 个')
})

it('项目进度按风险与逾期优先排序，首页只展示前六个并记录隐藏数量', () => {
  const projects = Array.from({ length: 8 }, (_, index) => ({
    code: `P${index + 1}`, name: `项目${index + 1}`, stage: 'execution', status: 'active',
    ...(index === 7 ? { riskLevel: 'high', overdueMilestones: 1 }
      : index === 5 ? { riskLevel: 'medium' } : { riskLevel: 'low' }),
  }))
  const view = projectPortfolioView({ ...baseHome, projects })
  expect(view.projectTotal).toBe(8)
  expect(view.projects.length).toBe(PORTFOLIO_PROJECT_LIMIT)
  expect(view.hiddenProjectCount).toBe(8 - PORTFOLIO_PROJECT_LIMIT)
  expect(view.projects[0]?.code).toBe('P8')
  expect(view.projects[1]?.code).toBe('P6')
  expect(view.projects[0]?.tone).toBe('danger')
  expect(view.projects[1]?.tone).toBe('neutral')
})
