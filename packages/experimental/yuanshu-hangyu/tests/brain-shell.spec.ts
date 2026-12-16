// @vitest-environment jsdom
/** 验证老板运营演示跨页面的同一订单、组织层级、设备责任与人员成果闭环。 */
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
/** 重新执行外壳脚本，用来验证「嵌入父窗口」时的全屏协作分支。 */
const shellSource = (): string => readFileSync(resolve(root, 'brain-shell.js'), 'utf8')
beforeEach(async () => {
  vi.useFakeTimers()
  const html = await readFile(resolve(root, 'index.html'), 'utf8')
  const bodyStart = html.indexOf('>', html.indexOf('<body')) + 1
  document.body.innerHTML = html.slice(bodyStart, html.indexOf('<script>', bodyStart))
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js', 'brain-risk.js', 'brain-operating-ui.js', 'brain-sync-data.js', 'brain-sync-model.js', 'brain-sync.js', 'brain-attention-data.js', 'brain-attention-model.js', 'brain-attention.js', 'brain-executive.js', 'brain-manufacturing-data.js', 'brain-manufacturing-model.js', 'brain-manufacturing.js', 'brain-execution.js', 'brain-equipment-data.js', 'brain-equipment-model.js', 'brain-equipment-view.js', 'brain-equipment.js', 'brain-agents-data.js', 'brain-agents-model.js', 'brain-agents-view.js', 'brain-agents.js', 'brain-shell.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
})
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); document.body.innerHTML = ''; document.body.className = ''; delete document.body.dataset.brainView; window.location.hash = '' })

it('顶部菜单栏默认隐藏，移入感应区不再展开', () => {
  const sensor = document.querySelector<HTMLElement>('#brain-nav-sensor')!
  const nav = document.querySelector<HTMLElement>('#brain-orbit-nav')!
  expect(document.body.classList.contains('brain-menu-dismissed')).toBe(true)
  expect(nav.style.display).toBe('none')
  expect(sensor.style.display).toBe('none')
  sensor.dispatchEvent(new Event('pointerenter'))
  nav.dispatchEvent(new Event('pointerenter'))
  nav.dispatchEvent(new Event('focusin'))
  expect(document.body.classList.contains('brain-menu-open')).toBe(false)
  vi.advanceTimersByTime(620)
  sensor.dispatchEvent(new Event('pointerenter'))
  expect(document.body.classList.contains('brain-menu-open')).toBe(false)
})

it('航宇智造版图与实时分析入口隐藏，隐藏页面不会被激活', () => {
  expect(document.querySelector('[data-brain-view="geo"]')).toBeNull()
  expect(document.querySelector('[data-brain-view="analysis"]')).toBeNull()
  expect(document.querySelector('[data-brain-panel="geo"]')?.classList.contains('is-active')).toBe(false)
  expect(document.querySelector('[data-brain-panel="analysis"]')?.classList.contains('is-active')).toBe(false)
  operatingUI().navigate('geo')
  operatingUI().navigate('analysis')
  expect(document.body.dataset.brainView).toBeUndefined()
  expect(document.body.classList.contains('brain-alt-view')).toBe(false)
})

it('菜单隐藏时忽略插件外壳转发的顶部移入事件', () => {
  const parent = window.parent
  Object.defineProperty(window, 'parent', { configurable: true, value: window })
  window.dispatchEvent(new MessageEvent('message', { source: window, data: { type: 'yuanshu-brain-menu', open: true } }))
  expect(document.body.classList.contains('brain-menu-open')).toBe(false)
  expect(document.body.classList.contains('brain-menu-dismissed')).toBe(true)
  Object.defineProperty(window, 'parent', { configurable: true, value: parent })
})

it('右上角全屏按钮可进入全屏并再次点击恢复，图标与文案随全屏状态切换', () => {
  const button = document.querySelector<HTMLButtonElement>('#brain-max-btn')!
  expect(button).toBeTruthy()
  expect(button.getAttribute('aria-pressed')).toBe('false')
  expect(button.title).toBe('全屏')

  const enter = vi.fn(() => Promise.resolve())
  const exit = vi.fn(() => Promise.resolve())
  Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: enter })
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit })
  try {
    button.click()
    expect(enter).toHaveBeenCalledTimes(1)

    // 浏览器完成切换后由 fullscreenchange 同步按钮状态
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.documentElement })
    document.dispatchEvent(new Event('fullscreenchange'))
    expect(button.classList.contains('is-full')).toBe(true)
    expect(button.getAttribute('aria-pressed')).toBe('true')
    expect(button.title).toContain('退出全屏')

    button.click()
    expect(exit).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    document.dispatchEvent(new Event('fullscreenchange'))
    expect(button.classList.contains('is-full')).toBe(false)
    expect(button.title).toBe('全屏')
  } finally {
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
    Reflect.deleteProperty(document, 'exitFullscreen')
    Reflect.deleteProperty(document, 'fullscreenElement')
  }
})

it('嵌入插件外壳时全屏交给外壳执行，由外壳回传状态，内页不自己抢全屏', () => {
  const postMessage = vi.fn()
  const originalParent = window.parent
  const originalRequest = Object.getOwnPropertyDescriptor(document.documentElement, 'requestFullscreen')
  const request = vi.fn(() => Promise.resolve())
  const stale = document.querySelector<HTMLButtonElement>('#brain-max-btn')!
  const button = stale.cloneNode(true) as HTMLButtonElement
  stale.replaceWith(button)
  Object.defineProperty(window, 'parent', { configurable: true, value: { postMessage } })
  Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: request })
  try {
    window.eval(shellSource())
    button.click()
    expect(postMessage).toHaveBeenCalledWith({ type: 'yuanshu-hangyu-fullscreen', on: true }, window.location.origin)
    expect(request).not.toHaveBeenCalled()

    const state = new MessageEvent('message', { data: { type: 'yuanshu-hangyu-fullscreen-state', on: true } })
    Object.defineProperty(state, 'source', { value: window.parent })
    window.dispatchEvent(state)
    expect(button.classList.contains('is-full')).toBe(true)
    expect(button.getAttribute('aria-pressed')).toBe('true')

    button.click()
    expect(postMessage).toHaveBeenCalledWith({ type: 'yuanshu-hangyu-fullscreen', on: false }, window.location.origin)

    const off = new MessageEvent('message', { data: { type: 'yuanshu-hangyu-fullscreen-state', on: false } })
    Object.defineProperty(off, 'source', { value: window.parent })
    window.dispatchEvent(off)
    expect(button.classList.contains('is-full')).toBe(false)
    expect(button.title).toBe('全屏')
  } finally {
    Object.defineProperty(window, 'parent', { configurable: true, value: originalParent })
    if (originalRequest) Object.defineProperty(document.documentElement, 'requestFullscreen', originalRequest)
    else Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
  }
})

/* ===== 以下为重建的跨页闭环用例：原文件在本次改动中被误截断，按当前实现重新覆盖同一批行为。 ===== */

type NavDetail = { view: string; context: Record<string, string> }

function captureNav(): { seen: NavDetail[]; stop: () => void } {
  const seen: NavDetail[] = []
  const listener = (event: Event): void => { seen.push((event as CustomEvent<NavDetail>).detail) }
  window.addEventListener('hangyu-operating-navigate', listener)
  return { seen, stop: () => { window.removeEventListener('hangyu-operating-navigate', listener) } }
}

declare global {
  interface Window {
    readonly HangyuOperatingUI: {
      readonly openFactory: (id: string) => void
      readonly navigate: (view: string, context?: Readonly<Record<string, string>>) => void
      readonly openOrder: (id: string) => void
      readonly closeOrder: () => void
    }
  }
}
const operatingUI = () => window.HangyuOperatingUI

it('运营监控中心不再提供全局经营总览和智能工厂入口及页面', () => {
  expect(document.querySelector('[data-brain-view="overview"]')).toBeNull()
  expect(document.querySelector('[data-brain-view="factory"]')).toBeNull()
  expect(document.querySelector('[data-brain-panel="overview"]')).toBeNull()
  expect(document.querySelector('[data-brain-panel="factory"]')).toBeNull()
  const nav = captureNav()
  try {
    operatingUI().navigate('overview')
    operatingUI().navigate('factory')
    operatingUI().openFactory('luan')
    expect(document.body.dataset.brainView).toBeUndefined()
    expect(nav.seen).toEqual([])
    expect(document.body.classList.contains('brain-alt-view')).toBe(false)
  } finally { nav.stop() }
})

it('从任意页面都能打开同一张订单的执行详情', () => {
  operatingUI().navigate('dispatch')
  operatingUI().openOrder('HY-025')
  const dialog = document.querySelector('.op-order-dialog')
  expect(dialog).toBeTruthy()
  const text = dialog?.textContent ?? ''
  expect(text).toContain('HY-025')
  expect(text).toContain('客户')
  expect(text).toContain('合同金额')
  expect(text).toContain('交付窗口')
  expect(text).toContain('订单进度')
  expect(dialog?.querySelectorAll('.op-work-chain article')).toHaveLength(3)
  expect(text).toContain('数据截至')
  operatingUI().closeOrder()
  expect(document.querySelector('.op-order-dialog')).toBeFalsy()
})

it('订单详情把设备上下文交回设备视图', () => {
  const nav = captureNav()
  try {
    operatingUI().openOrder('HY-025')
    const button = document.querySelector<HTMLButtonElement>('[data-equipment="EQ-LA-01"]')
    expect(button).toBeTruthy()
    button!.click()
    expect(document.querySelector('.op-order-dialog')).toBeFalsy()
    expect(document.body.dataset.brainView).toBe('equipment')
    expect(nav.seen.at(-1)).toEqual({ view: 'equipment', context: { equipmentId: 'EQ-LA-01' } })
  } finally { nav.stop() }
})

it('订单详情把人员上下文交回全员动态', () => {
  const nav = captureNav()
  try {
    operatingUI().openOrder('HY-025')
    const button = document.querySelector<HTMLButtonElement>('[data-person="P-LA-02"]')
    expect(button).toBeTruthy()
    button!.click()
    expect(document.body.dataset.brainView).toBe('people')
    expect(nav.seen.at(-1)).toEqual({ view: 'people', context: { personId: 'P-LA-02' } })
  } finally { nav.stop() }
})

it('订单详情把问题编号交回合并后的智能调度', () => {
  const nav = captureNav()
  operatingUI().openOrder('HY-025')
  const button = document.querySelector<HTMLButtonElement>('[data-case="CASE-025"]')
  expect(button).toBeTruthy()
  button!.click()
  expect(document.body.dataset.brainView).toBe('dispatch')
  expect(nav.seen.at(-1)).toEqual({ view: 'dispatch', context: { caseId: 'CASE-025' } })
  nav.stop()
})

it('订单详情里的工厂按钮在运营监控中心不再进入已删除的智能工厂', () => {
  const nav = captureNav()
  try {
    operatingUI().openOrder('HY-025')
    const button = document.querySelector<HTMLButtonElement>('[data-order-factory="luan"]')
    expect(button).toBeTruthy()
    button!.click()
    expect(document.body.dataset.brainView).toBeUndefined()
    expect(nav.seen).toEqual([])
  } finally { nav.stop() }
})

it('订单详情按 Esc 关闭并把焦点还给触发按钮', () => {
  const trigger = document.createElement('button')
  document.body.append(trigger)
  trigger.focus()
  operatingUI().openOrder('HY-018')
  expect(document.querySelector('.op-order-dialog')).toBeTruthy()
  expect(document.activeElement).toBe(document.querySelector('[data-close-order]'))
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  expect(document.querySelector('.op-order-dialog')).toBeFalsy()
  expect(document.activeElement).toBe(trigger)
  trigger.remove()
})

it('经营问题只表达待确认状态，未确认的方案不写成已改派', () => {
  operatingUI().navigate('agents')
  const panel = document.querySelector<HTMLElement>('[data-brain-panel="agents"]')!
  expect(panel.dataset.caseId).toBe('CASE-025')
  expect(panel.textContent).toContain('待人工确认')
  expect(panel.textContent).toContain('当前未改派')
  expect(panel.textContent).not.toContain('已改派')
})

it('设备页切换工厂后机器矩阵跟随该厂', () => {
  operatingUI().navigate('equipment')
  const panel = document.querySelector<HTMLElement>('[data-brain-panel="equipment"]')!
  expect(panel.dataset.factoryId).toBe('hefei')
  expect(panel.querySelectorAll('[data-ed-machine]').length).toBeGreaterThan(0)
  const luan = panel.querySelector<HTMLButtonElement>('[data-ed-plant="luan"]')
  expect(luan).toBeTruthy()
  luan!.click()
  expect(panel.dataset.factoryId).toBe('luan')
  expect(panel.querySelector('[data-ed-machine="EQ-LA-01"]')).toBeTruthy()
})

it('智能体页可以按问题编号切换阶段', () => {
  operatingUI().navigate('agents')
  const panel = document.querySelector<HTMLElement>('[data-brain-panel="agents"]')!
  expect(panel.dataset.caseId).toBe('CASE-025')
  const target = panel.querySelector<HTMLButtonElement>('[data-ad-case="CASE-018"]')
  expect(target).toBeTruthy()
  target!.click()
  expect(panel.dataset.caseId).toBe('CASE-018')
})

it('隐藏航宇智造版图和实时分析后，运营监控中心不再响应定位消息', () => {
  const navigate = (target: string) => window.dispatchEvent(new MessageEvent('message', {
    source: window.parent, origin: window.location.origin, data: { type: 'yuanshu-operations-page', target },
  }))
  navigate('analysis')
  navigate('risk')
  navigate('overview')
  navigate('https://example.com')
  expect(document.body.dataset.brainView).toBeUndefined()
  expect(document.body.classList.contains('brain-alt-view')).toBe(false)
})
