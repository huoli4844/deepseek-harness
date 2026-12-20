/** 经营工作台视图模型纯函数测试：档位、占位、筛选与各页签映射。 */
import { describe, expect, it } from 'vitest'
import { buildExecutiveViewModel } from '../src/client/viewmodel/index.ts'
import type { ExecutiveSnapshot } from '../src/client/model.ts'
import { deniedSnapshot, emptySnapshot, readySnapshot } from './fixtures.client.ts'

describe('经营工作台视图模型', () => {
  it('按北京时间展示数据更新时间', () => {
    const vm = buildExecutiveViewModel(readySnapshot())
    expect(vm.loadedAt).toContain('10:30')
  })

  it('经营工作台名称兼容旧版后台返回的总经理工作台文案', () => {
    const snapshot = readySnapshot()
    if (snapshot.profile.state !== 'ready') throw new Error('测试快照岗位来源应为就绪')
    const vm = buildExecutiveViewModel({
      ...snapshot,
      profile: {
        state: 'ready',
        data: { ...snapshot.profile.data, workbenchName: '总经理工作台' },
      },
    })
    expect(vm.home.mine.profile.workbench.value).toBe('经营工作台')
  })

  it('岗位范围展示真实字段，范围缺失时标记待确认而不是全公司', () => {
    const snapshot = readySnapshot()
    const vm = buildExecutiveViewModel(snapshot)
    const role = vm.home.mine.profile.roles[0]
    expect(role?.name).toBe('总经理')
    expect(role?.scope).toContain('范围类型 company')
    expect(role?.scope).toContain('部门 公司管理层')
    expect(role?.scope).toContain('2 个项目')
    const noScope = buildExecutiveViewModel({
      ...snapshot,
      profile: { state: 'ready', data: { roles: [{ name: '总经理', code: 'executive', projectCodes: [] }] } },
    })
    expect(noScope.home.mine.profile.roles[0]?.scope).toBe('范围待确认')
  })

  it('简报与决策队列就绪但无记录时显示 A 档占位并带来源', () => {
    const vm = buildExecutiveViewModel(emptySnapshot())
    const briefing = vm.home.mine.briefing
    expect(briefing.rows).toHaveLength(0)
    expect(briefing.placeholder.value).toBeUndefined()
    expect(briefing.placeholder.tier).toBe('ready')
    expect(briefing.placeholder.source).toBe('岗位简报')
    expect(vm.home.mine.decisions.placeholder.tier).toBe('ready')
    expect(vm.home.mine.decisions.selected).toBeUndefined()
  })

  it('决策队列支持按标题或摘要筛选并保持选中回退', () => {
    const vm = buildExecutiveViewModel(readySnapshot())
    const all = vm.home.mine.decisions
    expect(all.total).toBe(2)
    expect(all.selected?.title).toContain('PO-2026-018')
    const filtered = buildExecutiveViewModel(readySnapshot(), { decisionQuery: '预算' })
    expect(filtered.home.mine.decisions.filtered).toBe(1)
    expect(filtered.home.mine.decisions.selected?.title).toContain('PRJ-2026-007')
    const none = buildExecutiveViewModel(readySnapshot(), { decisionQuery: '不存在' })
    expect(none.home.mine.decisions.filtered).toBe(0)
    expect(none.home.mine.decisions.selected).toBeUndefined()
    expect(none.home.mine.decisions.filterEmptyNote).toContain('没有匹配')
  })

  it('经营驾驶舱展示真实汇总并标注来源，待接入指标保持 B/C 占位', () => {
    const vm = buildExecutiveViewModel(readySnapshot())
    const cockpit = vm.home.cockpit
    const project = cockpit.groups.find(group => group.id === 'project')
    expect(project?.state).toBe('ready')
    expect(project?.metrics.find(metric => metric.id === 'project-total')?.field.value).toBe('6 个')
    expect(project?.metrics.find(metric => metric.id === 'project-total')?.field.source).toBe('项目运营汇总')
    const finance = cockpit.groups.find(group => group.id === 'finance')
    expect(finance?.metrics.find(metric => metric.id === 'finance-contract')?.field.value).toBe('620,000 元')
    expect(finance?.metrics.find(metric => metric.id === 'finance-margin-rate')?.field.value).toBe('9.68%')
    const pending = cockpit.pending
    expect(pending.find(metric => metric.id === 'pending-dashboards')?.field.tier).toBe('schema-pending')
    expect(pending.find(metric => metric.id === 'pending-revenue')?.field.tier).toBe('not-connected')
    expect(pending.every(metric => metric.field.value === undefined && metric.field.source !== '')).toBe(true)
    expect(cockpit.salesMonths.rows[1]?.amount).toBe('203,400 元')
  })

  it('项目指标缺失字段显示占位而不是零', () => {
    const snapshot: ExecutiveSnapshot = {
      ...readySnapshot(),
      projectOperations: { state: 'ready', data: { name: '', projects: [], metrics: { total: 2 } } },
    }
    const vm = buildExecutiveViewModel(snapshot)
    const project = vm.home.cockpit.groups.find(group => group.id === 'project')
    expect(project?.metrics.find(metric => metric.id === 'project-total')?.field.value).toBe('2 个')
    const missing = project?.metrics.find(metric => metric.id === 'project-budget')
    expect(missing?.field.value).toBeUndefined()
    expect(missing?.field.tier).toBe('ready')
  })

  it('来源受限时指标组不展示数值，但仍标示缺口说明', () => {
    const vm = buildExecutiveViewModel(deniedSnapshot())
    expect(vm.home.mine.profile.state).toBe('denied')
    expect(vm.home.mine.briefing.state).toBe('denied')
    expect(vm.home.mine.decisions.state).toBe('denied')
    expect(vm.home.cockpit.groups.every(group => group.state === 'denied' && group.metrics.length === 0)).toBe(true)
    expect(vm.risks.crossState).toBe('denied')
    expect(vm.overview.operatingState).toBe('denied')
  })

  it('经营总览包含六个业务域入口、B 类流程计数说明与真实附加指标', () => {
    const vm = buildExecutiveViewModel(readySnapshot())
    const overview = vm.overview
    expect(overview.domains.map(domain => domain.id)).toEqual(['procurement', 'material', 'quality', 'finance', 'human', 'project'])
    expect(overview.domains.find(domain => domain.id === 'procurement')?.panelId).toBe('yuanshu-procurement-center')
    expect(overview.domains.find(domain => domain.id === 'quality')?.metrics.map(metric => [metric.id, metric.field.value])).toEqual([
      ['domain-quality-inspections', '23 条'],
      ['domain-quality-ncm', '4 条'],
      ['domain-quality-exceptions', '2 条'],
    ])
    expect(overview.domains.find(domain => domain.id === 'human')?.metrics.map(metric => [metric.id, metric.field.value])).toEqual([
      ['domain-human-users', '30 条'],
      ['domain-human-headcount', '42 人'],
      ['domain-human-departures', '2 人'],
      ['domain-human-contract-due', '3 份'],
    ])
    expect(overview.domains.find(domain => domain.id === 'finance')?.metrics.find(metric => metric.id === 'domain-finance-contract')?.field.value).toBe('620,000 元')
    expect(overview.flowPlaceholder.tier).toBe('schema-pending')
    expect(overview.flowPlaceholder.source).toContain('待接入')
    expect(overview.operatingExtras.find(metric => metric.id === 'extras-customers')?.field.value).toBe('8 条')
    expect(overview.salesMonths.rows).toHaveLength(2)
  })

  it('风险与协同复用风险任务和决策投影，待审批任务展示 DAG 只读任务', () => {
    const vm = buildExecutiveViewModel(readySnapshot())
    const risks = vm.risks
    expect(risks.risks).toHaveLength(1)
    expect(risks.risks[0]?.title).toBe('采购交付延期')
    expect(risks.risks[0]?.meta.find(entry => entry.label === '编号')?.value).toBe('R-001')
    expect(risks.tasks).toHaveLength(1)
    expect(risks.tasks[0]?.meta.some(entry => entry.label === '负责人')).toBe(true)
    expect(risks.decisions.total).toBe(2)
    expect(risks.approvalsState).toBe('ready')
    expect(risks.approvals).toHaveLength(2)
    expect(risks.approvals[0]?.title).toBe('采购付款审批')
    expect(risks.approvals[0]?.meta.find(entry => entry.label === '类型')?.value).toBe('DAG 审批任务')
    expect(risks.approvals[0]?.meta.find(entry => entry.label === '审批人')?.value).toBe('财务负责人')
    expect(risks.approvalsNote).toContain('不提供审批按钮')
  })

  it('专题下钻与经营报告保留六个入口、口径说明及助手提示词', () => {
    const vm = buildExecutiveViewModel(readySnapshot())
    expect(vm.drill.cards.map(card => card.panelId)).toEqual([
      'yuanshu-procurement-center',
      'yuanshu-material-center',
      'yuanshu-quality-center',
      'yuanshu-finance-center',
      'yuanshu-human-center',
      'yuanshu-project-management',
    ])
    expect(vm.reports.templates).toHaveLength(3)
    expect(vm.reports.draftsPlaceholder.tier).toBe('not-connected')
    expect(vm.reports.draftsPlaceholder.value).toBeUndefined()
    expect(vm.reports.caliber.map(group => group.grade)).toEqual(['A', 'B', 'C'])
    expect(vm.reports.prompts.every(prompt => prompt.prompt.includes('待接入'))).toBe(true)
  })
})
