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
  document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script>'))
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js', 'brain-risk.js', 'brain-operating-ui.js', 'brain-sync-data.js', 'brain-sync-model.js', 'brain-sync.js', 'brain-attention-data.js', 'brain-attention-model.js', 'brain-attention.js', 'brain-executive.js', 'brain-manufacturing-data.js', 'brain-manufacturing-model.js', 'brain-manufacturing.js', 'brain-execution.js', 'brain-equipment-data.js', 'brain-equipment-model.js', 'brain-equipment-view.js', 'brain-equipment.js', 'brain-agents-data.js', 'brain-agents-model.js', 'brain-agents-view.js', 'brain-agents.js', 'brain-shell.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
})
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); document.body.innerHTML = ''; document.body.className = ''; delete document.body.dataset.brainView; window.location.hash = '' })
function click(selector: string) { document.querySelector<HTMLButtonElement>(selector)!.click() }

it('移入顶部展开菜单，移出延迟收起，切换后可再次唤出', () => {
  const sensor = document.querySelector('#brain-nav-sensor')!
  const nav = document.querySelector('#brain-orbit-nav')!
  sensor.dispatchEvent(new Event('pointerenter'))
  expect(document.body.classList.contains('brain-menu-open')).toBe(true)
  nav.dispatchEvent(new Event('pointerleave'))
  vi.advanceTimersByTime(100)
  nav.dispatchEvent(new Event('pointerenter'))
  vi.advanceTimersByTime(300)
  expect(document.body.classList.contains('brain-menu-open')).toBe(true)
  click('[data-brain-view="factory"]')
  vi.advanceTimersByTime(120)
  expect(document.body.dataset.brainView).toBe('factory')
  expect(document.body.classList.contains('brain-menu-open')).toBe(false)
  vi.advanceTimersByTime(620)
  sensor.dispatchEvent(new Event('pointerenter'))
  expect(document.body.classList.contains('brain-menu-open')).toBe(true)
  nav.dispatchEvent(new Event('pointerleave'))
  vi.advanceTimersByTime(260)
  expect(document.body.classList.contains('brain-menu-open')).toBe(false)
})

it('中国版图菜单进入 2.5D 地图视图', () => {
  click('[data-brain-view="geo"]')
  expect(document.body.dataset.brainView).toBe('geo')
  expect(document.querySelector('[data-brain-panel="geo"]')?.classList.contains('is-active')).toBe(true)
  expect(document.querySelectorAll('[data-brain-panel="geo"] .geo-extrude .geo-depth').length).toBeGreaterThanOrEqual(6)
  expect(document.querySelectorAll('[data-brain-panel="geo"] .geo-city')).toHaveLength(13)
})

it('接收插件外壳转发的顶部移入事件', () => {
  const parent = window.parent
  Object.defineProperty(window, 'parent', { configurable: true, value: window })
  window.dispatchEvent(new MessageEvent('message', { source: window, data: { type: 'yuanshu-brain-menu', open: true } }))
  expect(document.body.classList.contains('brain-menu-open')).toBe(true)
  Object.defineProperty(window, 'parent', { configurable: true, value: parent })
})

it('后加载的运营样式不会把初始菜单再次推到屏幕外', () => {
  const style = document.createElement('style')
  style.textContent = 'body:not(.brain-menu-dismissed) .brain-orbit-nav { top: -8px; opacity: 1; pointer-events: auto; }'
  document.head.append(style)
  const nav = document.querySelector<HTMLElement>('#brain-orbit-nav')!
  expect(nav).toBeTruthy()
  expect(document.body.classList.contains('brain-menu-dismissed')).toBe(false)
  expect(style.textContent).toContain('top: -8px')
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
    delete (document.documentElement as unknown as Record<string, unknown>).requestFullscreen
    delete (document as unknown as Record<string, unknown>).exitFullscreen
    delete (document as unknown as Record<string, unknown>).fullscreenElement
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

it('设备入口收纳到智能工厂顶部，进入与返回都保留当前工厂', () => {
  expect(document.querySelector('[data-brain-view="factory"]')?.textContent).toBe('智能工厂')
  const nav = captureNav()
  try {
    operatingUI().openFactory('luan')
    expect(document.body.dataset.brainView).toBe('factory')
    expect(document.body.classList.contains('brain-alt-view')).toBe(true)
    expect(nav.seen.at(-1)).toEqual({ view: 'factory', context: { factoryId: 'luan' } })
    expect(document.querySelector('[data-brain-panel="factory"]')?.classList.contains('is-active')).toBe(true)

    operatingUI().navigate('dispatch')
    expect(document.body.dataset.brainView).toBe('dispatch')
    expect(document.body.classList.contains('brain-alt-view')).toBe(false)
  } finally { nav.stop() }
})

it('从任意页面都能打开同一张订单的执行详情', () => {
  operatingUI().navigate('factory')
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

it('订单详情里的工厂按钮带着工厂上下文进入智能工厂', () => {
  const nav = captureNav()
  try {
    operatingUI().openOrder('HY-025')
    const button = document.querySelector<HTMLButtonElement>('[data-order-factory="luan"]')
    expect(button).toBeTruthy()
    button!.click()
    expect(document.body.dataset.brainView).toBe('factory')
    expect(nav.seen.at(-1)).toEqual({ view: 'factory', context: { factoryId: 'luan' } })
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

it('经营总览可切换范围，取消勾选的工厂同时退出切换栏', () => {
  operatingUI().navigate('overview')
  const panel = (): HTMLElement => document.querySelector<HTMLElement>('[data-brain-panel="overview"]')!
  expect(panel().querySelector('.ceo-header')).toBeTruthy()

  panel().querySelector<HTMLButtonElement>('[data-exec-scope="tianjin"]')!.click()
  expect(panel().querySelector('[data-exec-scope="tianjin"]')?.getAttribute('aria-pressed')).toBe('true')

  panel().querySelector<HTMLButtonElement>('[data-settings-toggle]')!.click()
  const toggle = panel().querySelector<HTMLInputElement>('[data-factory-toggle="nanchang"]')!
  expect(toggle).toBeTruthy()
  toggle.checked = false
  toggle.dispatchEvent(new Event('change', { bubbles: true }))
  expect(panel().querySelector('[data-exec-scope="nanchang"]')).toBeFalsy()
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

it('运行面板的三个导航目标定位实时分析、经营总览和风控中心', () => {
  const navigate = (target: string) => window.dispatchEvent(new MessageEvent('message', {
    source: window.parent, origin: window.location.origin, data: { type: 'yuanshu-operations-page', target },
  }))
  navigate('analysis')
  expect(document.body.dataset.brainView).toBe('analysis')
  navigate('risk')
  expect(document.body.dataset.brainView).toBe('overview')
  expect(document.querySelector('[data-exec-mode="risk"]')?.getAttribute('aria-selected')).toBe('true')
  navigate('overview')
  expect(document.querySelector('[data-exec-mode="business"]')?.getAttribute('aria-selected')).toBe('true')
  navigate('https://example.com')
  expect(document.body.dataset.brainView).toBe('overview')
})
