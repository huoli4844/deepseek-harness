/** 项目工作台视图模型：指标、个人字段、关注事项与受控文档表格的纯函数验证。 */
import { expect, it } from 'vitest'
import type { ProjectHome } from '../src/client/modules/platform-home/project-home-model.ts'
import {
  analysisAssistantContext, controlledDocumentPageCount, controlledDocumentRows, personalSectionCounts, personalWorkbenchView,
  projectAnalysisAttention, projectAnalysisMetrics, projectAssistantContext,
} from '../src/client/modules/platform-home/project-workbench-viewmodel.ts'

const baseHome: ProjectHome = { name: '', employee: { tenantId: '3', userId: 42 }, rows: [], items: [] }

it('聚合指标缺失时全部保持空值占位，不编造为零', () => {
  const metrics = projectAnalysisMetrics(undefined)
  expect(metrics.length).toBeGreaterThan(0)
  expect(metrics.every(item => item.value === undefined && item.status === 'pending')).toBe(true)
  const attention = projectAnalysisAttention(undefined)
  expect(attention.filter(item => item.status === 'not-connected').map(item => item.key)).toEqual(['health', 'trend'])
  expect(attention.find(item => item.key === 'health')?.value).toBeUndefined()
})

it('宿主汇总缺失时只从已加载项目卡推导可核对指标', () => {
  const projects = [
    { code: 'P1', name: '项目甲', stage: 'execution', status: 'active', riskLevel: 'high', progressPercent: 40,
      milestoneDone: 1, milestoneTotal: 2, overdueMilestones: 1, contractAmount: 100, budgetTotal: 80,
      actualTotal: 30, laborHours: 10, laborCost: 200 },
    { code: 'P2', name: '项目乙', stage: 'design', status: 'completed', riskLevel: 'medium', progressPercent: 60,
      milestoneDone: 2, milestoneTotal: 2, overdueMilestones: 0, contractAmount: 200, budgetTotal: 100,
      actualTotal: 50, laborHours: 20, laborCost: 300 },
  ]
  const metrics = projectAnalysisMetrics(undefined, projects)
  const value = (key: string) => metrics.find(item => item.key === key)?.value
  expect(value('total')).toBe('2 个')
  expect(value('active')).toBe('1 个')
  expect(value('completed')).toBe('1 个')
  expect(value('riskHigh')).toBe('1 个')
  expect(value('avgProgress')).toBe('50%')
  expect(value('milestones')).toBe('3 / 4 项')
  expect(value('overdueMilestones')).toBe('1 项')
  expect(value('overdueProjects')).toBe('1 个')
  expect(value('contractTotal')).toBe('¥300')
  expect(value('laborHours')).toBe('30 小时')
  expect(projectAnalysisAttention(undefined, projects).find(item => item.key === 'mediumRisk')?.value).toBe('1 个')
})

it('聚合指标按真实数值格式化，跨项目健康度保持待接入', () => {
  const metrics = projectAnalysisMetrics({
    total: 2, active: 2, completed: 1, riskHigh: 1, avgProgress: 50, milestoneDone: 1, milestoneTotal: 2,
    overdueMilestones: 1, overdueProjects: 1, contractTotal: 1200, budgetTotal: 1000, actualTotal: 400,
    laborHours: 10, laborCost: 200, nextNode: { name: '样件验证', planDate: '2026-12-20', project: '项目甲' },
  })
  const value = (key: string) => metrics.find(item => item.key === key)?.value
  expect(value('total')).toBe('2 个')
  expect(value('avgProgress')).toBe('50%')
  expect(value('milestones')).toBe('1 / 2 项')
  expect(value('contractTotal')).toBe('¥1,200')
  expect(value('laborHours')).toBe('10 小时')
  const attention = projectAnalysisAttention({
    riskHigh: 1, overdueMilestones: 1, overdueProjects: 1,
    nextNode: { name: '样件验证', planDate: '2026-12-20', project: '项目甲' },
  })
  expect(attention.find(item => item.key === 'nextNode')?.value).toBe('项目甲 · 样件验证 · 2026-12-20')
  expect(attention.find(item => item.key === 'health')?.status).toBe('not-connected')
})

it('岗位投影未返回个人字段时把各分组标为不可用，不把聚合指标当个人待办', () => {
  const view = personalWorkbenchView({ ...baseHome, metrics: { total: 2 } })
  expect(view.hasPersonalField).toBe(false)
  expect(view.statsAvailable).toBe(false)
  expect(view.sections.map(section => `${section.key}:${section.state}`)).toEqual([
    'tasks:unavailable', 'risks:unavailable', 'gates:unavailable', 'milestones:unavailable',
  ])
  expect(personalSectionCounts(view.sections)).toEqual({
    tasks: '暂未提供', risks: '暂未提供', gates: '暂未提供', milestones: '暂未提供',
  })
})

it('个人字段存在时保留真实字段与助手上下文，缺字段不补值', () => {
  const view = personalWorkbenchView({
    ...baseHome,
    my_tasks: [{ id: 1, name: '电机样机装配', code: 'T-1024', project_name: 'PRJ-2026-007', owner_name: '当前员工', plan_end: '2026-12-15', status: 'overdue' }],
    my_task_stats: { total: 3, pending: 1 },
    risks: [{ id: 2, title: '供应商交期风险', risk_code: 'R-018', project_name: 'PRJ-2026-007', handler_name: '当前员工' }],
    gates: [{ id: 3, gate_name: '样件评审门禁', plan_date: '2026-12-22', status: 'pending' }],
    milestones: [{ id: 4, name: '样件验证', plan_date: '2026-12-20', status: 'pending' }],
  })
  expect(view.hasPersonalField).toBe(true)
  expect(view.statsAvailable).toBe(true)
  expect(view.stats.find(item => item.label === '合计')?.value).toBe('3')
  expect(view.stats.find(item => item.label === '已完成')?.value).toBeUndefined()
  const tasks = view.sections.find(section => section.key === 'tasks')
  expect(tasks?.rows[0]?.title).toBe('T-1024 · 电机样机装配')
  expect(tasks?.rows[0]?.projectName).toBe('PRJ-2026-007')
  expect(personalSectionCounts(view.sections)).toEqual({ tasks: '1 项', risks: '1 项', gates: '1 项', milestones: '1 项' })
  expect(tasks?.rows[0]?.fields.find(field => field.label === '计划结束')?.value).toBe('2026-12-15')
  expect(tasks?.rows[0]?.context).toContain('任务：T-1024 · 电机样机装配')
  expect(view.sections.find(section => section.key === 'risks')?.rows[0]?.context).toContain('风险：R-018 · 供应商交期风险')
  expect(view.sections.find(section => section.key === 'gates')?.rows[0]?.fields.find(field => field.label === '负责人')?.value).toBeUndefined()
  expect(view.sections.find(section => section.key === 'milestones')?.rows[0]?.title).toBe('样件验证')
})

it('受控文档表格只映射编号与名称，总页数缺总数时保持未知', () => {
  expect(controlledDocumentPageCount(undefined)).toBeUndefined()
  expect(controlledDocumentPageCount(0)).toBe(1)
  expect(controlledDocumentPageCount(41)).toBe(3)
  const rows = controlledDocumentRows({ rows: [{ id: '7', code: 'CD-2026-001', name: '项目管理程序文件' }], total: 1 })
  expect(rows).toEqual([{ key: '7', cells: { code: 'CD-2026-001', name: '项目管理程序文件' } }])
  expect(controlledDocumentRows(undefined)).toEqual([])
})

it('助手上下文只包含真实存在的字段', () => {
  expect(projectAssistantContext({ code: 'A', name: '项目甲', stage: 'execution', status: 'active' }))
    .toContain('项目：A 项目甲')
  expect(projectAssistantContext({ code: 'A', name: '项目甲', stage: 'execution', status: 'active' }))
    .not.toContain('进度')
  expect(analysisAssistantContext({ total: 2, active: 1 })).toContain('在管项目：2 个')
  expect(analysisAssistantContext(undefined)).toBe('项目分析指标')
})
