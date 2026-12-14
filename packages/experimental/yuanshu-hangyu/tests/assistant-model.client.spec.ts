/** 浮窗边界的纯计算测试；不访问 DOM 或宿主会话。 */
import { expect, it } from 'vitest'
import { clampAssistant, resizeAssistant } from '../src/client/assistant-model.ts'

it('拖动到窗口外时保留完整浮窗和关闭入口', () => {
  expect(clampAssistant({ x: -100, y: -90 }, { width: 1280, height: 800 })).toEqual({ x: 8, y: 24, width: 440, height: 660 })
  expect(clampAssistant({ x: 1800, y: 1000 }, { width: 1280, height: 800 })).toEqual({ x: 832, y: 132, width: 440, height: 660 })
})

it('向右下拉伸受视口约束，向左上拉伸固定对侧且保留最小尺寸', () => {
  const start = { x: 200, y: 100, width: 440, height: 500 }
  const viewport = { width: 1280, height: 800 }
  expect(resizeAssistant(start, 'se', 1000, 1000, viewport)).toEqual({ x: 200, y: 100, width: 1072, height: 692 })
  expect(resizeAssistant(start, 'nw', 1000, 1000, viewport)).toEqual({ x: 320, y: 240, width: 320, height: 360 })
  expect(resizeAssistant(start, 'nw', -1000, -1000, viewport)).toEqual({ x: 8, y: 24, width: 632, height: 576 })
})

it('自定义尺寸在移动及视口变小后保留或裁到可见范围', () => {
  expect(clampAssistant({ x: 100, y: 100, width: 700, height: 500 }, { width: 1280, height: 800 }))
    .toEqual({ x: 100, y: 100, width: 700, height: 500 })
  const narrow = clampAssistant({ x: 100, y: 100, width: 700, height: 500 }, { width: 300, height: 300 })
  expect(narrow).toEqual({ x: 8, y: 24, width: 284, height: 268 })
})

it('窄屏缩小尺寸且关闭入口仍在视口内', () => {
  const result = clampAssistant({ x: 900, y: 700 }, { width: 360, height: 580 })
  expect(result.x + result.width).toBeLessThanOrEqual(352)
  expect(result.y + result.height).toBeLessThanOrEqual(572)
})
