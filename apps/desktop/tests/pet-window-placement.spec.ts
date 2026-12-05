/** 桌宠贴近屏幕四边时，窗口和工具栏保持在工作区内。 */
import { expect, it } from 'vitest'
import { placePetWindow } from '../src/pet-window-placement.ts'

const area = { x: 100, y: 100, width: 1200, height: 800 }
const windowSize = { x: 0, y: 0, width: 360, height: 260 }

it('靠近四边时朝内展开并保持形象贴边', () => {
  expect(placePetWindow(500, 108, windowSize, area)).toEqual({ x: 358, y: 100, edge: 'top' })
  expect(placePetWindow(500, 810, windowSize, area)).toEqual({ x: 358, y: 640, edge: 'bottom' })
  expect(placePetWindow(108, 440, windowSize, area)).toEqual({ x: 100, y: 351, edge: 'left' })
  expect(placePetWindow(1216, 440, windowSize, area)).toEqual({ x: 940, y: 351, edge: 'right' })
})

it('屏幕工作区较小时仍不让窗口越界', () => {
  const small = { x: 0, y: 0, width: 380, height: 280 }
  const result = placePetWindow(370, 270, windowSize, small)
  expect(result.x).toBeGreaterThanOrEqual(0)
  expect(result.x + windowSize.width).toBeLessThanOrEqual(small.width)
  expect(result.y).toBeGreaterThanOrEqual(0)
  expect(result.y + windowSize.height).toBeLessThanOrEqual(small.height)
})
