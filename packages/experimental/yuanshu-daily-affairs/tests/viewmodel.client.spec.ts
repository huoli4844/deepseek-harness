/** 公共中心视图模型纯函数测试：我的工作的筛选、占位与状态降级。 */
import { describe, expect, it } from 'vitest'
import type { MyWorkContributionData } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { buildMyWorkViewModel } from '../src/client/my-work-viewmodel.ts'
import { buildMyWorkAggregateModel } from '../src/client/my-work-items-viewmodel.ts'
import type { MyWorkItemsSourceEntry } from '../src/client/my-work-items-model.ts'
import {
  deniedMyWorkSnapshot,
  emptyMyWorkSnapshot,
  readyMyWorkSnapshot,
} from './fixtures.client.ts'

describe('我的工作视图模型', () => {
  it('展示岗位范围、简报、决策、工作台投影、日报周报与七个快捷入口', () => {
    const vm = buildMyWorkViewModel(readyMyWorkSnapshot())
    expect(vm.loadedAt).toContain('10:30')
    const role = vm.header.roles[0]
    expect(role?.name).toBe('项目经理')
    expect(role?.scope).toContain('部门')
    expect(role?.scope).toContain('项目管理部')
    expect(role?.scope).toContain('2 个项目')
    expect(role?.scope).not.toContain('department')
    expect(vm.header.workbench).toBe('项目工作台')
    expect(vm.header.tenant).toBe('少仕')
    expect(vm.header.capabilityItems).toEqual(['workbench', 'projects'])
    expect(vm.briefing.greeting).toBe('下午好，李经理')
    expect(vm.briefing.kpis.map(kpi => kpi.label)).toEqual(['今日待办', '风险事项'])
    expect(vm.briefing.today[0]?.title).toBe('今日待办')
    expect(vm.briefing.exceptions[0]?.title).toBe('交付延期')
    expect(vm.milestones.rows[0]?.title).toBe('M1 样件验证')
    expect(vm.milestones.rows[0]?.detail).toBe('EP220501 · 2026-12-25')
    expect(vm.decisions.total).toBe(1)
    expect(vm.decisions.items[0]?.title).toBe('AR-2026-0013 待检待入库')
    expect(vm.decisions.items[0]?.domain).toBe('采购')
    expect(vm.decisions.items[0]?.severity).toBe('高')
    expect(vm.decisions.items[0]?.recommendation).toBe('核验到货数量并完成检验入库')
    expect(vm.home.tasks).toBe(2)
    expect(vm.home.overdueTasks).toBe(1)
    expect(vm.home.risks).toBe(1)
    expect(vm.home.highRisks).toBe(1)
    expect(vm.projectTotal.total).toBe(20)
    expect(vm.dailyReport.state).toBe('ready')
    expect(vm.dailyReport.status).toBe('已提交')
    expect(vm.dailyReport.meta).toContain('已保存 1 天')
    expect(vm.dailyReport.sections[0]).toEqual({ label: '今日完成', text: '完成我的工作日报接入' })
    expect(vm.weeklyReport.state).toBe('ready')
    expect(vm.weeklyReport.period).toContain('2026-12-21')
    expect(vm.weeklyReport.sections[0]).toEqual({ label: '进展摘要', text: '完成工作台改造' })
    expect(vm.quickEntries.map(entry => entry.panelId)).toEqual([
      'yuanshu-procurement-center',
      'yuanshu-material-center',
      'yuanshu-quality-center',
      'yuanshu-finance-center',
      'yuanshu-human-center',
      'yuanshu-project-management',
      'yuanshu-executive-center',
    ])
  })

  it('项目工作台名称兼容旧版后台返回的项目管理工作台文案', () => {
    const snapshot = readyMyWorkSnapshot()
    if (snapshot.profile.state !== 'ready') throw new Error('测试快照岗位来源应为就绪')
    const vm = buildMyWorkViewModel({
      ...snapshot,
      profile: {
        state: 'ready',
        data: { ...snapshot.profile.data, workbenchName: '项目管理工作台' },
      },
    })
    expect(vm.header.workbench).toBe('项目工作台')
  })

  it('工作台标题仅在对应工作台面板可用时展示', () => {
    const snapshot = readyMyWorkSnapshot()
    if (snapshot.profile.state !== 'ready') throw new Error('测试快照岗位来源应为就绪')
    expect(buildMyWorkViewModel(snapshot, { availablePanels: ['yuanshu-my-work'] }).header.workbench).toBeUndefined()
    expect(buildMyWorkViewModel(snapshot, { availablePanels: ['yuanshu-project-management'] }).header.workbench)
      .toBe('项目工作台')
    const procurement: typeof snapshot = {
      ...snapshot,
      profile: {
        state: 'ready',
        data: { ...snapshot.profile.data, workbenchCode: 'procurement', workbenchName: '采购工作台' },
      },
    }
    expect(buildMyWorkViewModel(procurement, { availablePanels: ['yuanshu-project-management'] }).header.workbench)
      .toBeUndefined()
    expect(buildMyWorkViewModel(procurement, { availablePanels: ['yuanshu-procurement-center'] }).header.workbench)
      .toBe('采购工作台')
  })

  it('风险任务支持按类型筛选并回退选中项，未知英文状态不直接展示', () => {
    const all = buildMyWorkViewModel(readyMyWorkSnapshot())
    expect(all.items.total).toBe(2)
    expect(all.items.riskCount).toBe(1)
    expect(all.items.taskCount).toBe(1)
    expect(all.items.selected?.id).toBe('risk-7')
    expect(all.items.list[0]?.meta).toContain('状态 待处理')
    expect(all.items.list[1]?.fields.find(field => field.id === 'status')?.field.value).toBeUndefined()

    const risks = buildMyWorkViewModel(readyMyWorkSnapshot(), { filter: 'risk' })
    expect(risks.items.filtered).toBe(1)
    expect(risks.items.list[0]?.kindLabel).toBe('风险')
    const tasks = buildMyWorkViewModel(readyMyWorkSnapshot(), { filter: 'task' })
    expect(tasks.items.list.map(item => item.id)).toEqual(['task-8'])
    expect(tasks.items.selected?.title).toBe('确认样件评审计划')
  })

  it('来源就绪但无数据时显示占位，受限时各区域标记受限', () => {
    const empty = buildMyWorkViewModel(emptyMyWorkSnapshot())
    expect(empty.header.roles).toHaveLength(0)
    expect(empty.briefing.kpis).toHaveLength(0)
    expect(empty.briefing.today).toHaveLength(0)
    expect(empty.decisions.items).toHaveLength(0)
    expect(empty.items.total).toBe(0)
    expect(empty.items.selected).toBeUndefined()
    expect(empty.milestones.rows).toHaveLength(0)
    expect(empty.home.tasks).toBe(0)
    expect(empty.home.risks).toBe(0)
    expect(empty.projectTotal.total).toBe(0)
    expect(empty.dailyReport.status).toBe('未填写')
    expect(empty.dailyReport.emptyText).toContain('近两月')
    expect(empty.weeklyReport.status).toBe('未填写')
    expect(empty.weeklyReport.emptyText).toContain('本周及上一周')

    const denied = buildMyWorkViewModel(deniedMyWorkSnapshot())
    expect(denied.header.state).toBe('denied')
    expect(denied.briefing.state).toBe('denied')
    expect(denied.items.state).toBe('denied')
    expect(denied.milestones.state).toBe('denied')
    expect(denied.decisions.state).toBe('denied')
    expect(denied.home.state).toBe('denied')
    expect(denied.projectTotal.state).toBe('denied')
    expect(denied.dailyReport.state).toBe('denied')
    expect(denied.weeklyReport.state).toBe('denied')
  })
})

function sourceEntry(id: string, title: string, data: MyWorkContributionData): MyWorkItemsSourceEntry {
  return {
    contribution: {
      id,
      title,
      placement: 'main',
      order: 1,
      items: { panelId: `panel-${id}`, openLabel: `打开${title}`, load: async () => data },
    },
    data,
  }
}

describe('待办汇总视图模型', () => {
  it('合并各插件待办并隐藏就绪但无待办的分组，筛选项保留真实计数', () => {
    const entries = [
      sourceEntry('procurement', '采购待办', {
        state: 'ready', items: [{ id: 'order:1', title: 'PO-MINE', status: '已确认' }],
      }),
      sourceEntry('quality', '质量待办', {
        state: 'ready', items: [
          { id: 'inspection:1', title: 'INSP-ME', status: '待检验', summary: '来料检验' },
          { id: 'ncm:1', title: 'NCM-MINE', status: '待处理' },
        ],
      }),
      sourceEntry('material', '物资待办', { state: 'ready', items: [] }),
    ]
    const model = buildMyWorkAggregateModel(entries)
    expect(model.totalCount).toBe(3)
    expect(model.sourceCount).toBe(3)
    expect(model.incompleteCount).toBe(0)
    expect(model.filters).toEqual([
      { id: 'all', label: '全部', count: 3 },
      { id: 'procurement', label: '采购待办', count: 1 },
      { id: 'quality', label: '质量待办', count: 2 },
    ])
    expect(model.groups.map(group => group.id)).toEqual(['procurement', 'quality'])
    expect(model.groups[1]?.items[0]?.key).toBe('quality:inspection:1')
  })

  it('支持按插件筛选与关键词过滤，筛选空来源时保留分组与空态，无匹配时给出筛选空态', () => {
    const entries = [
      sourceEntry('procurement', '采购待办', {
        state: 'ready', items: [{ id: 'order:1', title: 'PO-MINE', status: '已确认' }],
      }),
      sourceEntry('quality', '质量待办', {
        state: 'ready', items: [{ id: 'inspection:1', title: 'INSP-ME', status: '待检验', summary: '来料检验' }],
      }),
      sourceEntry('material', '物资待办', { state: 'ready', items: [] }),
    ]
    const byPlugin = buildMyWorkAggregateModel(entries, { filter: 'procurement' })
    expect(byPlugin.groups.map(group => group.id)).toEqual(['procurement'])
    expect(byPlugin.groups[0]?.items.map(item => item.title)).toEqual(['PO-MINE'])
    // 数量为 0 的插件不再生成筛选项，指向它的筛选回退为全部。
    expect(byPlugin.filters.some(option => option.id === 'material')).toBe(false)
    const zeroPlugin = buildMyWorkAggregateModel(entries, { filter: 'material' })
    expect(zeroPlugin.filter).toBe('all')
    expect(zeroPlugin.groups.map(group => group.id)).toEqual(['procurement', 'quality'])
    const searched = buildMyWorkAggregateModel(entries, { query: '来料' })
    expect(searched.groups.map(group => group.id)).toEqual(['quality'])
    const unmatched = buildMyWorkAggregateModel(entries, { query: '不存在' })
    expect(unmatched.groups).toHaveLength(0)
    expect(unmatched.emptyText).toContain('没有匹配')
  })

  it('来源受限或加载中时不伪造总数，保留来源状态说明', () => {
    const entries = [
      sourceEntry('procurement', '采购待办', {
        state: 'ready', items: [{ id: 'order:1', title: 'PO-MINE' }],
      }),
      sourceEntry('quality', '质量待办', {
        state: 'denied', items: [], deniedText: '质量待办权限受限',
      }),
    ]
    const model = buildMyWorkAggregateModel(entries)
    expect(model.totalCount).toBeUndefined()
    expect(model.filters[0]?.count).toBeUndefined()
    expect(model.filters[2]?.count).toBeUndefined()
    expect(model.incompleteCount).toBe(1)
    const quality = model.groups.find(group => group.id === 'quality')
    expect(quality?.state).toBe('denied')
    expect(quality?.stateText).toBe('质量待办权限受限')
    expect(quality?.items).toEqual([])
  })

  it('汇总未完成时返回单一加载模型，不展示半成品分组与计数', () => {
    const entries = [
      sourceEntry('procurement', '采购待办', { state: 'ready', items: [{ id: 'order:1', title: 'PO-MINE' }] }),
      sourceEntry('quality', '质量待办', { state: 'ready', items: [{ id: 'inspection:1', title: 'INSP-ME' }] }),
    ]
    const model = buildMyWorkAggregateModel(entries, { loading: true })
    expect(model.loading).toBe(true)
    expect(model.groups).toEqual([])
    expect(model.filters).toEqual([])
    expect(model.totalCount).toBeUndefined()
    expect(model.sourceCount).toBe(2)
    expect(model.emptyText).toContain('正在汇总')
  })
})
