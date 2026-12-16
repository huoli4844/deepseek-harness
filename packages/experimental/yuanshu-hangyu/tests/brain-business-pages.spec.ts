// @vitest-environment jsdom
/** 验证经营与交付、产能与排产等业务页仍复用全局经营总览与智能工厂页面。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'

const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
const scripts = [
  'brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js', 'brain-risk.js', 'brain-operating-ui.js',
  'brain-sync-data.js', 'brain-sync-model.js', 'brain-sync.js', 'brain-attention-data.js', 'brain-attention-model.js',
  'brain-attention.js', 'brain-executive.js', 'brain-manufacturing-data.js', 'brain-manufacturing-model.js',
  'brain-manufacturing.js', 'brain-execution.js', 'brain-equipment-data.js', 'brain-equipment-model.js',
  'brain-equipment-view.js', 'brain-equipment.js', 'brain-agents-data.js', 'brain-agents-model.js', 'brain-agents-view.js',
  'brain-agents.js', 'brain-shell.js',
]

async function mount(search: string): Promise<void> {
  vi.useFakeTimers()
  window.history.replaceState({}, '', `/?${search}`)
  const html = await readFile(resolve(root, 'index.html'), 'utf8')
  const bodyStart = html.indexOf('>', html.indexOf('<body')) + 1
  document.body.innerHTML = html.slice(bodyStart, html.indexOf('<script>', bodyStart))
  for (const file of scripts) window.eval(await readFile(resolve(root, file), 'utf8'))
}

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  document.body.innerHTML = ''
  document.body.className = ''
  delete document.body.dataset.brainView
  delete document.body.dataset.brainBusiness
  window.history.replaceState({}, '', '/')
})

it('经营与交付仍加载全局经营总览，范围和设置切换正常', async () => {
  await mount('business=delivery')
  expect(document.body.dataset.brainBusiness).toBe('delivery')
  expect(document.body.dataset.brainView).toBe('overview')
  const panel = document.querySelector<HTMLElement>('[data-brain-panel="overview"]')!
  expect(panel.classList.contains('is-active')).toBe(true)
  expect(panel.querySelector('.ceo-header')).toBeTruthy()
  expect(document.querySelector('[data-brain-panel="factory"]')).toBeNull()

  panel.querySelector<HTMLButtonElement>('[data-exec-scope="tianjin"]')!.click()
  expect(panel.querySelector('[data-exec-scope="tianjin"]')?.getAttribute('aria-pressed')).toBe('true')

  panel.querySelector<HTMLButtonElement>('[data-settings-toggle]')!.click()
  const toggle = panel.querySelector<HTMLInputElement>('[data-factory-toggle="nanchang"]')!
  expect(toggle).toBeTruthy()
  toggle.checked = false
  toggle.dispatchEvent(new Event('change', { bubbles: true }))
  expect(panel.querySelector('[data-exec-scope="nanchang"]')).toBeFalsy()
})

it('经营与交付响应运行面板的全局经营总览与风控中心定位', async () => {
  await mount('business=delivery')
  const navigate = (target: string) => window.dispatchEvent(new MessageEvent('message', {
    source: window.parent, origin: window.location.origin, data: { type: 'yuanshu-operations-page', target },
  }))
  navigate('risk')
  expect(document.querySelector('[data-exec-mode="risk"]')?.getAttribute('aria-selected')).toBe('true')
  navigate('overview')
  expect(document.querySelector('[data-exec-mode="business"]')?.getAttribute('aria-selected')).toBe('true')
})

it.each(['capacity', 'quality', 'equipment', 'energy'] as const)('%s 业务页仍加载智能工厂对应运行分页', async (business) => {
  await mount(`business=${business}`)
  expect(document.body.dataset.brainBusiness).toBe(business)
  expect(document.body.dataset.brainView).toBe('factory')
  const panel = document.querySelector<HTMLElement>('[data-brain-panel="factory"]')!
  expect(panel.classList.contains('is-active')).toBe(true)
  expect(panel.querySelector('.fc-header')).toBeTruthy()
  expect(document.querySelector('[data-brain-panel="overview"]')).toBeNull()
})
