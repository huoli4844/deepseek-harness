/** 岗位工作台投影：只验证真实记录映射与空状态，不依赖网络。 */
import { describe, expect, it } from 'vitest'
import { EMPTY_PROJECTIONS, parseHomePayload } from '../src/client/operator/source.ts'
import { buildOperatorViewModel, filterDecisionQueue, selectDecisionItem, selectProjectCard } from '../src/client/operator/viewmodel.ts'
import { PLACEHOLDER } from '../src/client/operator/constants.ts'

describe('岗位工作台视图模型', () => {
  it('空投影不再生成经营数字、风险、项目或职能演示内容', () => {
    const vm = buildOperatorViewModel(EMPTY_PROJECTIONS)
    expect(vm.overview.kpis).toEqual([])
    expect(vm.overview.laborHours.projectRows).toEqual([])
    expect(vm.decisions.queue).toEqual([])
    expect(vm.projects.cards).toEqual([])
    expect(vm.functional.departments).toEqual([])
    expect(vm.evidence.chain).toEqual([])
    expect(vm.decisions.filters.map(item => item.count.value)).toEqual([undefined, undefined, undefined, undefined])
  })

  it('只显示投影返回的风险、简报、决策和项目名称', () => {
    const vm = buildOperatorViewModel({
      ...EMPTY_PROJECTIONS,
      risks: [{ kind: 'risk', id: 42, title: '真实风险', owner: '负责人' }],
      briefing: [{ title: '检验积压', detail: '7 · 待复检' }],
      decisions: [{ title: '批准采购单', detail: '超预算' }],
      projects: [{ title: '项目甲', detail: '' }, { title: '项目乙', detail: '' }],
    })
    expect(vm.decisions.queue.map(item => item.title.value)).toEqual(['真实风险', '检验积压', '批准采购单'])
    expect(vm.decisions.queue.every(item => item.title.tier === 'ready')).toBe(true)
    expect(vm.decisions.queue[1]?.meta.value).toBe('7 · 待复检')
    expect(vm.projects.cards.map(item => item.name.value)).toEqual(['项目甲', '项目乙'])
    expect(vm.projects.cards[0]?.stage.value).toBeUndefined()
    expect(vm.projects.detail?.panels).toEqual([])
    expect(selectDecisionItem(vm.decisions, 'decision-0').selected?.title.value).toBe('批准采购单')
    expect(filterDecisionQueue(vm.decisions, 'risk').queue.map(item => item.title.value)).toEqual(['真实风险'])
    expect(selectProjectCard(vm.projects, 'project-1').detail?.projectName.value).toBe('项目乙')
  })
})

describe('岗位投影响应解析', () => {
  it('跳过不符合结构的行和事项', () => {
    const parsed = parseHomePayload({
      name: '工作台',
      rows: [{ title: '真实记录', detail: '内容' }, { detail: '缺标题' }],
      items: [{ kind: 'risk', id: 1, title: '风险' }, { kind: 'unknown', id: 2, title: '跳过' }],
    })
    expect(parsed?.rows).toEqual([{ title: '真实记录', detail: '内容' }])
    expect(parsed?.items).toHaveLength(1)
    expect(parseHomePayload(null)).toBeUndefined()
    expect(PLACEHOLDER).toBe('— — —')
  })
})
