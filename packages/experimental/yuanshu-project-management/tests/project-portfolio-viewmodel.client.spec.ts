/** 项目驾驶舱视图模型：指标推导、优先排序、关键节点排序、首页展示上限与缺失状态验证。 */
import { expect, it } from 'vitest'
import type { ProjectHome } from '../src/client/modules/platform-home/project-home-model.ts'
import {
  PORTFOLIO_NODE_LIMIT, PORTFOLIO_PROJECT_LIMIT, projectPortfolioView,
} from '../src/client/modules/platform-home/project-portfolio-viewmodel.ts'

const baseHome: ProjectHome = { name: '', employee: { tenantId: '3', userId: 42 }, rows: [], items: [] }

it('宿主未返回汇总与项目列表时指标保持缺失占位，推进与节点均为空', () => {
  const view = projectPortfolioView(baseHome)
  expect(view.projectsAvailable).toBe(false)
  expect(view.projects).toEqual([])
  expect(view.projectTotal).toBe(0)
  expect(view.hiddenProjectCount).toBe(0)
  expect(view.nodes).toEqual([])
  expect(view.nodeTotal).toBe(0)
  expect(view.metrics.every(item => item.value === undefined && item.status === 'pending')).toBe(true)
})

it('宿主汇总缺失时从项目卡推导可核对指标', () => {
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
})

it('项目推进清单按风险与逾期优先排序，首页只展示前六个并记录隐藏数量', () => {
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

it('近期关键节点按计划日期升序，最多展示六个并记录隐藏数量与缺日期节点', () => {
  const projects = Array.from({ length: 8 }, (_, index) => ({
    code: `P${index + 1}`, name: `项目${index + 1}`, stage: 'execution', status: 'active',
    nextMilestone: index === 0
      ? { name: '无日期节点' }
      : { name: `节点${8 - index}`, planDate: `2026-12-${String(10 + index).padStart(2, '0')}` },
  }))
  const view = projectPortfolioView({ ...baseHome, projects })
  expect(view.nodeTotal).toBe(8)
  expect(view.nodes.length).toBe(PORTFOLIO_NODE_LIMIT)
  expect(view.hiddenNodeCount).toBe(8 - PORTFOLIO_NODE_LIMIT)
  const dated = view.nodes.filter(node => node.planDate !== undefined).map(node => node.planDate)
  expect(dated).toEqual([...dated].sort())
  expect(view.nodes.some(node => node.name === '无日期节点')).toBe(false)
})

it('驾驶舱项目行保留项目经理、交付日期与下一节点字段，空项目列表统计为零', () => {
  const view = projectPortfolioView({
    ...baseHome,
    projects: [
      {
        code: 'A', name: '项目甲', stage: 'execution', status: 'active', riskLevel: 'high', progressPercent: 60,
        managerName: '张工', endDate: '2026-12-31', overdueMilestones: 1,
        nextMilestone: { name: '样件验证', planDate: '2026-12-20' },
      },
    ],
    metrics: {
      total: 1, active: 1, riskHigh: 1, overdueMilestones: 1, avgProgress: 60,
      nextNode: { name: '样件验证', planDate: '2026-12-20', project: '项目甲' },
    },
  })
  expect(view.projects[0]?.managerName).toBe('张工')
  expect(view.projects[0]?.endDate).toBe('2026-12-31')
  expect(view.projects[0]?.nextMilestoneName).toBe('样件验证')
  expect(view.projects[0]?.nextMilestoneDate).toBe('2026-12-20')
  expect(view.nodes[0]).toMatchObject({ code: 'A', projectName: '项目甲', name: '样件验证', planDate: '2026-12-20' })
  const empty = projectPortfolioView({ ...baseHome, projects: [] })
  expect(empty.metrics.find(item => item.key === 'total')?.value).toBe('0 个')
})
