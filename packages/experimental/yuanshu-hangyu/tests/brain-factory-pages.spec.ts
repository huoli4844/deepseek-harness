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

it('能源管理按厂切换七日数据，末日只计入累计值，不计算当日变化', async () => {
  const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js',
    'brain-manufacturing-data.js', 'brain-manufacturing-model.js', 'brain-manufacturing-pages.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
  installTestApi()
  for (const [id, total, average] of [['hefei', '19,671', 2895.8], ['tianjin', '12,298', 1780.8],
    ['nanchang', '13,151', 1943.5], ['luan', '21,130', 3038.8]] as const) {
    const dom = new JSDOM(String(window.eval(
      `window.HangyuFactoryPages.energy(window.HangyuOperating.manufacturing.select('${id}'), window.HangyuTestApi)`)))
    const doc = dom.window.document
    expect(doc.querySelector('.fc-metrics b')?.textContent).toBe(`${total}kWh`)
    expect(doc.querySelector('[data-fc-peer][aria-pressed="true"]')?.getAttribute('data-fc-peer')).toBe(id)
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(7)
    expect(doc.querySelector('tbody tr td:nth-child(3)')?.textContent).toBe('—')
    const [compare, chart, output, machinesChart] = Array.from(doc.querySelectorAll('[data-chart-spec]'), node =>
      parseChartSpec(JSON.parse(node.getAttribute('data-chart-spec') ?? '')))
    expect(compare?.kind === 'line' && compare.data.series.length).toBe(4)
    expect(output?.kind === 'line' && output.data.series.length).toBe(2)
    expect(machinesChart?.kind === 'line' && machinesChart.data.series.length).toBe(2)
    expect(doc.querySelector('.fc-energy-focus button')?.textContent).toContain('六安 12-05 较前日用电 -2,386 kWh，产量 -168 件')
    expect(chart?.kind === 'combo' && chart.data.series[1]?.values).toEqual(Array(7).fill(average))
    // 设备用量为厂级口径的分摊：各设备逐日合计必须等于本厂每日用电量。
    if (machinesChart?.kind === 'line' && chart?.kind === 'combo') {
      const daily = chart.data.series[0]?.values as number[]
      expect(machinesChart.data.series.reduce((total, serie) => total + (serie.values[0] as number), 0)).toBe(daily[0])
      expect(machinesChart.data.series.reduce((total, serie) => total + (serie.values[6] as number), 0)).toBe(daily[6])
    }
    dom.window.close()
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
