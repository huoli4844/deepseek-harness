// @vitest-environment jsdom
/** 显示偏好持久化读写与用户排序投影的纯函数行为。 */
import { afterEach, describe, expect, it } from 'vitest'
import { loadPanelDisplay, PANEL_DISPLAY_KEY, savePanelDisplay, sortPanelsByUserOrder } from '../src/client/panel-display.ts'
import type { SidebarPanelMetadata } from '../src/client/contract/slots.ts'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'

afterEach(() => { localStorage.clear() })

const panel = (id: string, order: number): SidebarPanelMetadata => ({ id: id as MainPanelId, order, label: id })

describe('显示偏好存储', () => {
  it('无存储、隐私模式或结构非法时回退默认值', () => {
    expect(loadPanelDisplay()).toEqual({ unpinned: [], order: [], moreHidden: false })
    localStorage.setItem(PANEL_DISPLAY_KEY, '{')
    expect(loadPanelDisplay()).toEqual({ unpinned: [], order: [], moreHidden: false })
    localStorage.setItem(PANEL_DISPLAY_KEY, JSON.stringify({ unpinned: 'notes', order: [1, null, 'tasks'] }))
    expect(loadPanelDisplay()).toEqual({ unpinned: [], order: ['tasks'], moreHidden: false })
  })

  it('保存后原样读回', () => {
    savePanelDisplay({ unpinned: ['notes'], order: ['tasks', 'notes'], moreHidden: true })
    expect(loadPanelDisplay()).toEqual({ unpinned: ['notes'], order: ['tasks', 'notes'], moreHidden: true })
  })

  it('缺少或非布尔 moreHidden 时按显示处理', () => {
    localStorage.setItem(PANEL_DISPLAY_KEY, JSON.stringify({ unpinned: [], order: [] }))
    expect(loadPanelDisplay().moreHidden).toBe(false)
    localStorage.setItem(PANEL_DISPLAY_KEY, JSON.stringify({ unpinned: [], order: [], moreHidden: 'yes' }))
    expect(loadPanelDisplay().moreHidden).toBe(false)
  })
})

describe('用户排序投影', () => {
  it('无用户排序时保持注册顺序', () => {
    const panels = [panel('a', 2), panel('b', 1)]
    expect(sortPanelsByUserOrder(panels, [])).toEqual(panels)
  })

  it('已排序面板按用户顺序在前，未列出面板保持注册顺序在后', () => {
    const panels = [panel('a', 2), panel('b', 1), panel('c', 3)]
    expect(sortPanelsByUserOrder(panels, ['c', 'b']).map(({ id }) => id)).toEqual(['c', 'b', 'a'])
  })

  it('不改入参数组', () => {
    const panels = [panel('a', 2), panel('b', 1)]
    sortPanelsByUserOrder(panels, ['b'])
    expect(panels.map(({ id }) => id)).toEqual(['a', 'b'])
  })
})
