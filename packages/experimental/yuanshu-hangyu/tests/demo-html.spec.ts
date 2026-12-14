/** 验证成本演示页的样式与交互脚本按原顺序嵌入，隔离显示时无需再请求子资源。 */
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { COST_ASSETS, MANUFACTURING_ASSETS, inlineCostAssets, inlineManufacturingAssets } from '../src/demo-html.ts'

it('成本页内嵌全部本地样式和脚本', async () => {
  const root = new URL('../demo/cost/', import.meta.url)
  const html = await readFile(new URL('index.html', root), 'utf8')
  const entries = await Promise.all(COST_ASSETS.map(async name => [
    name, await readFile(new URL(name, root), 'utf8'),
  ] as const))
  const output = inlineCostAssets(html, Object.fromEntries(entries))
  expect(output).toContain('<style>\n')
  expect(output).toContain('<script>\n')
  for (const name of COST_ASSETS) expect(output).not.toContain(`="${name}"`)
  expect(output.indexOf('高保真原型 · 交互引擎')).toBeLessThan(output.indexOf('成本视角原型 · 渲染与交互'))
})

it('制造流程页内嵌全部本地样式和脚本', async () => {
  const root = new URL('../demo/manufacturing/', import.meta.url)
  const html = await readFile(new URL('index.html', root), 'utf8')
  const entries = await Promise.all(MANUFACTURING_ASSETS.map(async name => [
    name, await readFile(new URL(name, root), 'utf8'),
  ] as const))
  const output = inlineManufacturingAssets(html, Object.fromEntries(entries))
  expect(output).toContain('<title>制造运营流程</title>')
  for (const name of MANUFACTURING_ASSETS) expect(output).not.toContain(`="${name}"`)
  expect(output.indexOf('高保真原型 · 交互引擎')).toBeLessThan(output.indexOf('制造运营流程 —— 演示数据与交互'))
})
