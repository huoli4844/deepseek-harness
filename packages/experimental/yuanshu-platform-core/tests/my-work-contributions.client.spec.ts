/** 我的工作贡献注册表测试：排序、重复保护、注销与订阅通知。 */
import { describe, expect, it } from 'vitest'
import { createMyWorkContributionService } from '../src/client/my-work-contributions.ts'

const component = () => null

describe('我的工作贡献注册表', () => {
  it('按位置与顺序生成稳定快照，并在注销后移除', () => {
    const service = createMyWorkContributionService()
    const listener = () => { notifications += 1 }
    let notifications = 0
    const unsubscribe = service.subscribe(listener)
    const disposeSide = service.register({ id: 'side', title: '侧栏', placement: 'side', order: 5, component })
    const disposeMain = service.register({ id: 'main', title: '主区', component })
    const disposeFirst = service.register({ id: 'first', title: '主区前置', placement: 'main', order: 10, component })
    expect(service.getSnapshot().map(entry => entry.id)).toEqual(['first', 'main', 'side'])
    expect(service.getSnapshot().find(entry => entry.id === 'main')?.order).toBe(100)
    expect(notifications).toBe(3)
    disposeFirst()
    disposeSide()
    disposeMain()
    expect(service.getSnapshot()).toEqual([])
    unsubscribe()
    service.register({ id: 'after', title: '取消订阅后', component })
    expect(notifications).toBe(6)
  })

  it('重复贡献标识与缺少渲染或数据源的定义直接失败', () => {
    const service = createMyWorkContributionService()
    service.register({ id: 'duplicate', title: '首个', component })
    expect(() => service.register({ id: 'duplicate', title: '重复', component })).toThrow(/Duplicate my-work contribution id/u)
    expect(() => service.register({ id: 'empty', title: '空定义' })).toThrow(/without component or items/u)
    const dispose = service.register({
      id: 'items-only', title: '数据源', items: {
        panelId: 'panel', openLabel: '打开', load: async () => ({ state: 'ready', items: [] }),
      },
    })
    expect(service.getSnapshot().some(entry => entry.id === 'items-only')).toBe(true)
    dispose()
    expect(service.getSnapshot().some(entry => entry.id === 'items-only')).toBe(false)
  })
})
