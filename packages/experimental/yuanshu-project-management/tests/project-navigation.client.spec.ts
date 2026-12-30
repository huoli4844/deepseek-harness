/** 项目工作台导航规则：快捷入口、个人事项下钻、关注项下钻与项目列表筛选。 */
import { expect, it } from 'vitest'
import type { ProjectCardData } from '../src/client/modules/platform-home/ProjectCardList.tsx'
import {
  attentionNavigation, filterProjects, findProject, metricNavigation, nextNodeNavigation,
  personalRowNavigation, personalSectionActionLabel, personalSectionNavigation, prioritizeProjects,
  PROJECT_LIST_FILTERS, PROJECT_QUICK_LINKS, projectFilterCounts, projectMatchesFilter,
} from '../src/client/modules/platform-home/project-navigation.ts'

const cards: readonly ProjectCardData[] = [
  { code: 'A', name: '项目甲', stage: 'execution', status: 'active', riskLevel: 'high', overdueMilestones: 1, managerName: '张经理' },
  { code: 'B', name: '项目乙', stage: 'design', status: 'active', riskLevel: 'medium' },
  { code: 'C', name: '项目丙', stage: 'closure', status: 'completed', riskLevel: 'low' },
]

it('快捷入口覆盖项目经理每日页签，个人分组映射到对应业务页签', () => {
  expect(PROJECT_QUICK_LINKS.map(link => link.id)).toEqual([
    'tasks', 'risks', 'gates', 'milestones', 'deliveries', 'changes', 'documents',
  ])
  expect(personalSectionNavigation('tasks')).toEqual({ tab: 'tasks', taskView: 'tasks' })
  expect(personalSectionNavigation('risks')).toEqual({ tab: 'risks', riskView: 'risks' })
  expect(personalSectionNavigation('gates')).toEqual({ tab: 'tasks', taskView: 'gates' })
  expect(personalSectionNavigation('milestones')).toEqual({ tab: 'overview', projectFilter: 'all', projectTab: 'milestones' })
  expect(personalSectionActionLabel('milestones')).toBe('前往项目里程碑办理')
})

it('个人事项下钻按项目名称或编码匹配项目卡，未匹配时保留页签目标不带项目', () => {
  const row = { key: 'tasks-1', title: 'T-1 · 装配', fields: [], context: '', projectName: '项目甲' }
  expect(personalRowNavigation('tasks', row, cards)).toEqual({ tab: 'tasks', taskView: 'tasks', projectCode: 'A' })
  expect(personalRowNavigation('milestones', { ...row, projectName: 'C' }, cards)).toEqual({
    tab: 'overview', projectFilter: 'all', projectTab: 'milestones', projectCode: 'C',
  })
  expect(personalRowNavigation('risks', { ...row, projectName: '未匹配项目' }, cards))
    .toEqual({ tab: 'risks', riskView: 'risks' })
  expect(findProject(cards, ' 项目乙 ')?.code).toBe('B')
  expect(findProject(cards, '')).toBeUndefined()
})

it('关注事项与指标下钻到项目列表筛选，未开放指标不提供跳转', () => {
  expect(attentionNavigation('highRisk')).toEqual({ tab: 'overview', projectFilter: 'high-risk' })
  expect(attentionNavigation('riskHigh')).toEqual({ tab: 'overview', projectFilter: 'high-risk' })
  expect(attentionNavigation('mediumRisk')).toEqual({ tab: 'overview', projectFilter: 'medium-risk' })
  expect(attentionNavigation('overdueProjects')).toEqual({ tab: 'overview', projectFilter: 'overdue' })
  expect(attentionNavigation('health')).toBeUndefined()
  expect(attentionNavigation('trend')).toBeUndefined()
  expect(metricNavigation('active')).toEqual({ tab: 'overview', projectFilter: 'active' })
  expect(metricNavigation('completed')).toEqual({ tab: 'overview', projectFilter: 'completed' })
  expect(metricNavigation('riskHigh')).toEqual({ tab: 'overview', projectFilter: 'high-risk' })
  expect(metricNavigation('riskMedium')).toEqual({ tab: 'overview', projectFilter: 'medium-risk' })
  expect(metricNavigation('overdueMilestones')).toEqual({ tab: 'overview', projectFilter: 'overdue' })
  expect(metricNavigation('laborHours')).toBeUndefined()
})

it('项目列表按高风险、中风险、逾期、状态与关键词筛选并统计数量', () => {
  expect(cards.filter(card => projectMatchesFilter(card, 'overdue')).map(card => card.code)).toEqual(['A'])
  expect(cards.filter(card => projectMatchesFilter(card, 'completed')).map(card => card.code)).toEqual(['C'])
  expect(filterProjects(cards, 'all', '张经理').map(card => card.code)).toEqual(['A'])
  expect(filterProjects(cards, 'active', '乙').map(card => card.code)).toEqual(['B'])
  expect(filterProjects(cards, 'high-risk', '乙')).toEqual([])
  expect(projectFilterCounts(cards)).toEqual({
    all: 3, 'high-risk': 1, 'medium-risk': 1, overdue: 1, active: 2, completed: 1,
  })
  expect(PROJECT_LIST_FILTERS.map(item => item.id)).toEqual(['all', 'high-risk', 'medium-risk', 'overdue', 'active', 'completed'])
})

it('最近未完成节点匹配到项目时选中项目并打开项目里程碑', () => {
  expect(nextNodeNavigation('项目甲', cards)).toEqual({
    tab: 'overview', projectFilter: 'all', projectCode: 'A', projectTab: 'milestones',
  })
  expect(nextNodeNavigation('不存在', cards)).toEqual({ tab: 'overview', projectFilter: 'all' })
  expect(nextNodeNavigation(undefined, cards)).toEqual({ tab: 'overview', projectFilter: 'all' })
})

it('项目卡按高风险与逾期优先排序，同级保持原顺序且不修改原数组', () => {
  const list: readonly ProjectCardData[] = [
    { code: 'L1', name: '低风险甲', stage: 'execution', status: 'active', riskLevel: 'low' },
    { code: 'M1', name: '中风险甲', stage: 'execution', status: 'active', riskLevel: 'medium' },
    { code: 'H1', name: '高风险无逾期', stage: 'execution', status: 'active', riskLevel: 'high' },
    { code: 'M2', name: '中风险逾期', stage: 'execution', status: 'active', riskLevel: 'medium', overdueMilestones: 1 },
    { code: 'H2', name: '高风险逾期', stage: 'execution', status: 'active', riskLevel: 'high', overdueMilestones: 2 },
    { code: 'L2', name: '低风险逾期', stage: 'execution', status: 'active', overdueMilestones: 1 },
    { code: 'U1', name: '未标注风险', stage: 'execution', status: 'active' },
  ]
  expect(prioritizeProjects(list).map(card => card.code)).toEqual(['H2', 'H1', 'M2', 'M1', 'L2', 'L1', 'U1'])
  expect(list.map(card => card.code)).toEqual(['L1', 'M1', 'H1', 'M2', 'H2', 'L2', 'U1'])
  expect(prioritizeProjects([])).toEqual([])
})
