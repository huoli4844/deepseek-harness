// @vitest-environment jsdom
/** 验证中国版图的能力物件、经营气泡与点击详情。 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, expect, it } from 'vitest'

const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
const page = readFileSync(resolve(root, 'index.html'), 'utf8')

beforeEach(() => {
  const bodyStart = page.indexOf('>', page.indexOf('<body')) + 1
  document.body.innerHTML = page.slice(bodyStart, page.indexOf('<script>', bodyStart))
  window.eval(readFileSync(resolve(root, 'brain-geo-provinces.js'), 'utf8'))
  window.eval(readFileSync(resolve(root, 'brain-geo.js'), 'utf8'))
})

function click(selector: string) {
  document.querySelector(selector)!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

it('每个基地展示三维物件、经营气泡与悬停详情', () => {
  expect(document.querySelectorAll('[data-geo-city]')).toHaveLength(13)
  expect(document.querySelectorAll('.geo-object')).toHaveLength(13)
  expect(document.querySelectorAll('.geo-tag')).toHaveLength(13)
  expect(document.querySelectorAll('.geo-live-cell')).toHaveLength(4)
  expect(document.querySelectorAll('[data-live-feed] li')).toHaveLength(4)
  expect(document.querySelector('[data-live="orders"]')?.textContent).toBe('86')
  expect(document.querySelector('[data-geo-icon="drone"]')).toBeTruthy()
  expect(Array.from(document.querySelectorAll('.geo-tag-text')).some(node => node.textContent?.includes('无人机 1200'))).toBe(true)
  expect(document.querySelectorAll('.geo-route')).toHaveLength(0)
  expect(document.querySelectorAll('.geo-provinces path')).toHaveLength(34)
  document.querySelector('[data-geo-city="shenyang"]')!.dispatchEvent(new MouseEvent('mouseenter', { clientX: 300, clientY: 240 }))
  const tip = document.querySelector('.geo-tip')!
  expect(tip.classList.contains('is-on')).toBe(true)
  expect(tip.textContent).toContain('沈阳')
  expect(tip.textContent).toContain('结构件产能')
  expect(tip.textContent).toContain('98.5%')
})

it('点击基地高亮物件并展示经营详情，返回后恢复概览', () => {
  const city = document.querySelector('[data-geo-city="hefei"]')!
  click('[data-geo-city="hefei"]')
  expect(city.classList.contains('is-selected')).toBe(true)
  expect(city.getAttribute('aria-pressed')).toBe('true')
  expect(document.querySelector('[data-geo-city="shanghai"]')?.classList.contains('is-dim')).toBe(true)
  const inspector = document.querySelector('.geo-inspector')!
  expect(inspector.textContent).toContain('合肥')
  expect(inspector.textContent).toContain('汽车零部件')
  expect(inspector.textContent).toContain('华东')
  expect(inspector.textContent).toContain('3 项实时指标')
  click('[data-geo-reset]')
  expect(document.querySelector('.geo-city.is-selected')).toBeFalsy()
  expect(document.querySelector('.geo-inspector')?.textContent).toContain('航宇智造网络')
})
