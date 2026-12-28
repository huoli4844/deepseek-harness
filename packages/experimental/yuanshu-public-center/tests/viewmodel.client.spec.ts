/** 公共中心视图模型纯函数测试：我的工作的筛选、占位与状态降级。 */
import { describe, expect, it } from 'vitest'
import { buildMyWorkViewModel } from '../src/client/my-work-viewmodel.ts'
import {
  deniedMyWorkSnapshot,
  emptyMyWorkSnapshot,
  readyMyWorkSnapshot,
} from './fixtures.client.ts'

describe('我的工作视图模型', () => {
  it('展示岗位范围、简报摘要、里程碑与七个快捷入口，并说明跨工作台聚合边界', () => {
    const vm = buildMyWorkViewModel(readyMyWorkSnapshot())
    expect(vm.loadedAt).toContain('10:30')
    const role = vm.header.roles[0]
    expect(role?.name).toBe('项目经理')
    expect(role?.scope).toContain('范围类型 department')
    expect(role?.scope).toContain('2 个项目')
    expect(vm.header.workbench.value).toBe('项目工作台')
    expect(vm.briefing.cards.map(card => card.title)).toEqual(['今日待办', '风险事项'])
    expect(vm.briefing.cards[1]?.field.value).toBeUndefined()
    expect(vm.briefing.cards[1]?.field.source).toBe('岗位简报')
    expect(vm.milestones.rows[0]?.title).toBe('M1 样件验证')
    expect(vm.quickEntries.map(entry => entry.panelId)).toEqual([
      'yuanshu-procurement-center',
      'yuanshu-material-center',
      'yuanshu-quality-center',
      'yuanshu-finance-center',
      'yuanshu-human-center',
      'yuanshu-project-management',
      'yuanshu-executive-center',
    ])
    expect(vm.aggregationNote).toContain('跨工作台')
    expect(vm.aggregationNote).toContain('统一接口')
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
    expect(vm.header.workbench.value).toBe('项目工作台')
  })

  it('风险任务支持按类型筛选并回退选中项，详情字段缺失保持占位', () => {
    const all = buildMyWorkViewModel(readyMyWorkSnapshot())
    expect(all.items.total).toBe(2)
    expect(all.items.riskCount).toBe(1)
    expect(all.items.taskCount).toBe(1)
    expect(all.items.selected?.id).toBe('risk-7')
    expect(all.items.list[1]?.fields.find(field => field.id === 'status')?.field.value).toBeUndefined()
    expect(all.items.list[1]?.fields.find(field => field.id === 'status')?.field.source).toBe('工作台风险与任务投影')

    const risks = buildMyWorkViewModel(readyMyWorkSnapshot(), { filter: 'risk' })
    expect(risks.items.filtered).toBe(1)
    expect(risks.items.list[0]?.kindLabel).toBe('风险')
    const tasks = buildMyWorkViewModel(readyMyWorkSnapshot(), { filter: 'task' })
    expect(tasks.items.list.map(item => item.id)).toEqual(['task-8'])
    expect(tasks.items.selected?.title).toBe('确认样件评审计划')
  })

  it('来源就绪但无数据时显示占位与来源，受限时各区域标记受限', () => {
    const empty = buildMyWorkViewModel(emptyMyWorkSnapshot())
    expect(empty.header.rolesPlaceholder.value).toBeUndefined()
    expect(empty.header.rolesPlaceholder.source).toBe('岗位档案')
    expect(empty.briefing.cards).toHaveLength(0)
    expect(empty.items.total).toBe(0)
    expect(empty.items.selected).toBeUndefined()
    expect(empty.milestones.rows).toHaveLength(0)

    const denied = buildMyWorkViewModel(deniedMyWorkSnapshot())
    expect(denied.header.state).toBe('denied')
    expect(denied.briefing.state).toBe('denied')
    expect(denied.items.state).toBe('denied')
    expect(denied.milestones.state).toBe('denied')
  })
})
