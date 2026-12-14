/** 形象浮层展示模型单测：状态到文案与可见性的映射。 */
import { describe, expect, it } from 'vitest'
import { avatarOverlayView } from '../src/client/avatar-viewmodel.ts'

describe('形象浮层状态映射', () => {
  it('不支持 WebGL 且无形象时提示环境限制，引导选择 2D 立绘', () => {
    const view = avatarOverlayView({ webgl: false, load: 'ready', hasModel: false, kind: 'vrm' })
    expect(view.showCanvas).toBe(false)
    expect(view.statusText).toContain('不支持 3D 渲染')
    expect(view.statusText).toContain('2D 立绘')
  })
  it('未选择形象时引导到设置的数字人形象分区', () => {
    const view = avatarOverlayView({ webgl: true, load: 'ready', hasModel: false, kind: 'vrm' })
    expect(view.statusText).toContain('数字人形象')
    expect(view.statusText).toContain('设置')
  })
  it('加载中与失败分别给出等待和设置引导文案', () => {
    expect(avatarOverlayView({ webgl: true, load: 'loading', hasModel: false, kind: 'vrm' }).statusText).toContain('正在加载')
    expect(avatarOverlayView({ webgl: true, load: 'failed', hasModel: false, kind: 'vrm' }).statusText).toContain('数字人形象')
  })
  it('VRM 模型就绪后隐藏文案并显示 3D 画布', () => {
    const view = avatarOverlayView({ webgl: true, load: 'ready', hasModel: true, kind: 'vrm' })
    expect(view.statusText).toBe('')
    expect(view.showCanvas).toBe(true)
    expect(view.showImage).toBe(false)
  })
  it('2D 形象就绪后显示立绘而非画布，不依赖 WebGL', () => {
    const view = avatarOverlayView({ webgl: false, load: 'ready', hasModel: true, kind: 'image' })
    expect(view.statusText).toBe('')
    expect(view.showImage).toBe(true)
    expect(view.showCanvas).toBe(false)
  })
  it('2D 形象加载中不预挂画布', () => {
    const view = avatarOverlayView({ webgl: true, load: 'loading', hasModel: true, kind: 'image' })
    expect(view.showCanvas).toBe(false)
    expect(view.showImage).toBe(false)
  })
})
