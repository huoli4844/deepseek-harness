// @vitest-environment jsdom
/** 工厂运行分页冒烟：四厂 × 四页均给出六项指标、可解析图表与洞察卡，且不出现占位数值。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { JSDOM } from 'jsdom'
import { expect, it } from 'vitest'
import { parseChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'

const escape = (value: unknown) => String(value).replace(/[&<>"']/g, char => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] as string))

/** 与页面共享同一套轻量渲染辅助，只记录图表规范供校验。 */
const api = {
  esc: escape,
  num: (value: number) => value.toLocaleString('zh-CN', { maximumFractionDigits: 1 }),
  head: (title: string, note: string) => `<header class="fc-section-head"><h2>${title}</h2><span>${note}</span></header>`,
  chart: (key: string, spec: object) => `<div class="fc-chart" data-factory-chart="${key}" data-chart-spec="${escape(JSON.stringify(spec))}"></div>`,
}

function installTestApi(): void {
  Object.defineProperty(window, 'HangyuTestApi', { configurable: true, value: api })
}

it('四厂四个运行分页的指标、图表与洞察均可渲染', async () => {
  const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js',
    'brain-manufacturing-data.js', 'brain-manufacturing-model.js', 'brain-manufacturing-pages.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
  installTestApi()
  expect(window.eval('typeof window.HangyuFactoryPages')).toBe('object')
  const modes = { production: 2, equipment: 3, quality: 2, material: 2 } as const
  for (const id of ['hefei', 'tianjin', 'nanchang', 'luan']) {
    for (const mode of Object.keys(modes) as (keyof typeof modes)[]) {
      const html = String(window.eval(
        `window.HangyuFactoryPages.${mode}(window.HangyuOperating.manufacturing.select('${id}'), window.HangyuTestApi)`))
      expect(html, `${id}/${mode} 不应出现占位数值`).not.toMatch(/NaN|undefined|null/)
      const dom = new JSDOM(`<body>${html}</body>`)
      const document = dom.window.document
      expect(document.querySelectorAll('.fc-metrics > div'), `${id}/${mode} 指标行`).toHaveLength(6)
      expect(document.querySelectorAll('.fc-ops-grid > .fc-panel'), `${id}/${mode} 四象限`).toHaveLength(4)
      expect(document.querySelectorAll('.fc-ops-insight'), `${id}/${mode} 洞察面板`).toHaveLength(1)
      expect(document.querySelectorAll('.fc-ops-insight-row'), `${id}/${mode} 洞察行`).toHaveLength(3)
      const charts = [...document.querySelectorAll<HTMLElement>('[data-chart-spec]')]
      expect(charts, `${id}/${mode} 图表数量`).toHaveLength(modes[mode])
      for (const node of charts) expect(() => parseChartSpec(JSON.parse(node.dataset.chartSpec ?? ''))).not.toThrow()
      dom.window.close()
    }
  }
})

it('模式栏口径随分页切换，运营总览沿用当班承诺口径', async () => {
  const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js',
    'brain-manufacturing-data.js', 'brain-manufacturing-model.js', 'brain-manufacturing-pages.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
  installTestApi()
  const note = (mode: string) => String(window.eval(
    `window.HangyuFactoryPages.note('${mode}', window.HangyuOperating.manufacturing.select('nanchang'), window.HangyuTestApi)`))
  expect(note('operation')).toBe('')
  expect(note('production')).toContain('152 / 240')
  expect(note('equipment')).toContain('1 / 2 台')
  expect(note('quality')).toContain('97.9%')
  expect(note('material')).toContain('7 / 9')
})
