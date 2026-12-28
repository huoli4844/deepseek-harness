/** 形象领域模型纯函数单测：口型映射、眨眼节奏、待机曲线与点击阈值判定。 */
import { describe, expect, it } from 'vitest'
import {
  AVATAR_SELECTION_CUSTOM, blinkProgress, DEFAULT_AVATAR_SELECTION, idleBreathOffset, idleSwayAngle,
  isClickMovement, isSupportedImageFile, mouthOpenFromRms, nextBlinkDelayMs, normalizeAvatarSelection,
  readAvatarSelection,
} from '../src/client/avatar-model.ts'

describe('口型开合映射', () => {
  it('静音与非数值输入收敛为 0，不产生 NaN', () => {
    expect(mouthOpenFromRms(0)).toBe(0)
    expect(mouthOpenFromRms(-0.5)).toBe(0)
    expect(mouthOpenFromRms(Number.NaN)).toBe(0)
  })
  it('正常响度映射到 0..1 区间且响度越高开口越大', () => {
    const quiet = mouthOpenFromRms(0.01)
    const loud = mouthOpenFromRms(0.5)
    expect(quiet).toBeGreaterThan(0)
    expect(loud).toBeGreaterThan(quiet)
    expect(loud).toBeLessThanOrEqual(1)
  })
  it('极响输入收敛到 1，不会突破全开', () => {
    expect(mouthOpenFromRms(4)).toBe(1)
  })
})

describe('眨眼节奏', () => {
  it('延迟落在 2..6 秒区间内', () => {
    expect(nextBlinkDelayMs(() => 0)).toBe(2000)
    expect(nextBlinkDelayMs(() => 1)).toBe(6000)
    expect(nextBlinkDelayMs(() => 0.5)).toBe(4000)
  })
  it('超界随机数被夹取，不产生异常间隔', () => {
    expect(nextBlinkDelayMs(() => -3)).toBe(2000)
    expect(nextBlinkDelayMs(() => 9)).toBe(6000)
  })
})

describe('眨眼进度曲线', () => {
  it('周期外与起点保持睁眼', () => {
    expect(blinkProgress(0)).toBe(0)
    expect(blinkProgress(500)).toBe(0)
    expect(blinkProgress(-1)).toBe(0)
  })
  it('前段渐闭、后段渐睁，中点完全闭眼', () => {
    expect(blinkProgress(96)).toBeCloseTo(1)
    expect(blinkProgress(48)).toBeLessThan(1)
    expect(blinkProgress(192)).toBeGreaterThan(0)
    expect(blinkProgress(192)).toBeLessThan(1)
  })
})

describe('待机动画曲线', () => {
  it('摇摆角度始终有界', () => {
    for (let t = 0; t < 20; t += 0.7) {
      expect(Math.abs(idleSwayAngle(t))).toBeLessThanOrEqual(0.061)
    }
  })
  it('呼吸位移始终有界且随时间变化', () => {
    expect(idleBreathOffset(0)).toBe(0)
    expect(Math.abs(idleBreathOffset(1.7))).toBeLessThanOrEqual(0.011)
  })
})

describe('点击与拖动阈值判定', () => {
  it('阈值内位移视为点击，包括零位移', () => {
    expect(isClickMovement(0, 0)).toBe(true)
    expect(isClickMovement(3, -3)).toBe(true)
  })
  it('任一方向超出阈值即视为拖动', () => {
    expect(isClickMovement(5, 0)).toBe(false)
    expect(isClickMovement(0, -5)).toBe(false)
  })
})

describe('2D 立绘文件判定', () => {
  it('图片扩展名与图片 MIME 均判定为立绘', () => {
    expect(isSupportedImageFile('avatar.PNG', '')).toBe(true)
    expect(isSupportedImageFile('立绘.webp', '')).toBe(true)
    expect(isSupportedImageFile('photo', 'image/jpeg')).toBe(true)
    expect(isSupportedImageFile('x.GIF', '')).toBe(true)
  })
  it('VRM 模型与未知类型不判为立绘', () => {
    expect(isSupportedImageFile('model.vrm', 'model/gltf-binary')).toBe(false)
    expect(isSupportedImageFile('notes.txt', 'text/plain')).toBe(false)
    expect(isSupportedImageFile('archive.zip', '')).toBe(false)
  })
})

describe('形象选择规范化', () => {
  it('内置 id 与 custom 原样保留，未知与缺失回退默认形象', () => {
    expect(normalizeAvatarSelection('male-cartoon')).toBe('male-cartoon')
    expect(normalizeAvatarSelection(AVATAR_SELECTION_CUSTOM)).toBe(AVATAR_SELECTION_CUSTOM)
    expect(normalizeAvatarSelection('unknown-id')).toBe(DEFAULT_AVATAR_SELECTION)
    expect(normalizeAvatarSelection(null)).toBe(DEFAULT_AVATAR_SELECTION)
    expect(normalizeAvatarSelection(undefined)).toBe(DEFAULT_AVATAR_SELECTION)
    expect(normalizeAvatarSelection('')).toBe(DEFAULT_AVATAR_SELECTION)
  })
  it('从存储读取选择：缺键回退默认，存储异常也回退默认', () => {
    expect(readAvatarSelection({ getItem: () => 'male-realistic' })).toBe('male-realistic')
    expect(readAvatarSelection({ getItem: () => null })).toBe(DEFAULT_AVATAR_SELECTION)
    expect(readAvatarSelection({ getItem: () => { throw new Error('隐私模式') } })).toBe(DEFAULT_AVATAR_SELECTION)
  })
})
