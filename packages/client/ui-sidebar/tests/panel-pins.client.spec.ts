// @vitest-environment jsdom
/** 侧栏面板显示偏好：取消固定、用户排序与「更多」菜单显隐持久化到 localStorage，新实例恢复。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPanelPins } from '../src/client/panel-pins.ts'

const KEY = 'dsh.sidebar.panel-display.v1'
const LEGACY_KEY = 'dsh.slot.manual-order.sidebar.panellist.v1'
afterEach(() => { localStorage.clear(); vi.restoreAllMocks() })

describe('侧栏面板显示偏好', () => {
  it('取消固定后写入 localStorage，并在新实例中恢复', () => {
    const pins = createPanelPins()
    pins.setPinned('notes', false)
    pins.setPinned('tasks', false)
    expect(pins.unpinned.getSnapshot()).toEqual(['notes', 'tasks'])
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ unpinned: ['notes', 'tasks'], order: [], moreHidden: false }))
    expect(createPanelPins().unpinned.getSnapshot()).toEqual(['notes', 'tasks'])
    pins.setPinned('notes', true)
    expect(pins.unpinned.getSnapshot()).toEqual(['tasks'])
    expect(createPanelPins().unpinned.getSnapshot()).toEqual(['tasks'])
  })

  it('插件管理面板可以隐藏与恢复', () => {
    const pins = createPanelPins()
    pins.setPinned('plugins', false)
    expect(pins.unpinned.getSnapshot()).toEqual(['plugins'])
    expect(createPanelPins().unpinned.getSnapshot()).toEqual(['plugins'])
    pins.setPinned('plugins', true)
    expect(pins.unpinned.getSnapshot()).toEqual([])
  })

  it('重复选择不改快照也不重写存储', () => {
    const pins = createPanelPins()
    pins.setPinned('notes', false)
    localStorage.setItem(KEY, JSON.stringify({ unpinned: ['notes'], order: [], moreHidden: false }))
    const snapshot = pins.unpinned.getSnapshot()
    const listener = vi.fn()
    pins.unpinned.subscribe(listener)
    pins.setPinned('notes', false)
    pins.setPinned('absent', true)
    expect(pins.unpinned.getSnapshot()).toBe(snapshot)
    expect(listener).not.toHaveBeenCalled()
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ unpinned: ['notes'], order: [], moreHidden: false }))
  })

  it('更多菜单可以隐藏与恢复，并在新实例中恢复', () => {
    const pins = createPanelPins()
    const listener = vi.fn()
    pins.subscribe(listener)
    pins.setMoreHidden(true)
    expect(pins.moreHidden.getSnapshot()).toBe(true)
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ unpinned: [], order: [], moreHidden: true }))
    expect(createPanelPins().moreHidden.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
    pins.setMoreHidden(true)
    expect(listener).toHaveBeenCalledTimes(1)
    pins.setMoreHidden(false)
    expect(pins.moreHidden.getSnapshot()).toBe(false)
  })

  it('保留未注册面板的隐藏 id', () => {
    const pins = createPanelPins()
    pins.setPinned('removed-plugin', false)
    pins.setPinned('notes', false)
    expect(pins.unpinned.getSnapshot()).toEqual(['removed-plugin', 'notes'])
    expect(createPanelPins().unpinned.getSnapshot()).toEqual(['removed-plugin', 'notes'])
  })

  it('忽略旧版存储键与损坏的 JSON，回退默认值', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify({ unpinned: ['notes'] }))
    localStorage.setItem(KEY, '{')
    expect(createPanelPins().unpinned.getSnapshot()).toEqual([])
    expect(createPanelPins().order.getSnapshot()).toEqual([])
    expect(createPanelPins().moreHidden.getSnapshot()).toBe(false)
  })

  it('用户排序写入 localStorage 并在新实例中恢复', () => {
    const pins = createPanelPins()
    const listener = vi.fn()
    pins.subscribe(listener)
    pins.setOrder(['tasks', 'notes'])
    expect(pins.order.getSnapshot()).toEqual(['tasks', 'notes'])
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ unpinned: [], order: ['tasks', 'notes'], moreHidden: false }))
    expect(createPanelPins().order.getSnapshot()).toEqual(['tasks', 'notes'])
    expect(listener).toHaveBeenCalledTimes(1)
    // 相同内容不重发布。
    pins.setOrder(['tasks', 'notes'])
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('外部模块写入偏好后广播事件可刷新当前快照，释放后不再监听', () => {
    const pins = createPanelPins()
    const listener = vi.fn()
    pins.unpinned.subscribe(listener)
    localStorage.setItem(KEY, JSON.stringify({ unpinned: ['plugins'], order: ['tasks', 'notes'], moreHidden: true }))
    window.dispatchEvent(new Event('dsh:sidebar-panel-display-changed'))
    expect(pins.unpinned.getSnapshot()).toEqual(['plugins'])
    expect(pins.order.getSnapshot()).toEqual(['tasks', 'notes'])
    expect(pins.moreHidden.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalled()
    pins.dispose()
    localStorage.setItem(KEY, JSON.stringify({ unpinned: [], order: [], moreHidden: false }))
    window.dispatchEvent(new Event('dsh:sidebar-panel-display-changed'))
    expect(pins.unpinned.getSnapshot()).toEqual(['plugins'])
  })
})
