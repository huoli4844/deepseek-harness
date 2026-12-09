// @vitest-environment jsdom
/** 面板分析覆盖范围隔离、七秒时序和关闭取消，不调用模型或生产服务。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { parseChartSpec } from '../../yuanshu-workbench/src/client/charts/model.ts'

const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
afterEach(() => { document.querySelector<HTMLButtonElement>('[data-panel-ai-close]')?.click(); vi.useRealTimers() })
it('经营、工厂和设备解读按当前范围生成，点击七秒后显示，关闭取消', async () => {
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js',
    'brain-manufacturing-data.js', 'brain-manufacturing-model.js', 'brain-equipment-data.js', 'brain-equipment-model.js',
    'brain-panel-analysis-charts.js', 'brain-panel-analysis-model.js']) window.eval(await readFile(resolve(root, file), 'utf8'))
  const evaluate = (context: object): string => String(window.eval(`JSON.stringify(window.HangyuPanelAnalysisModel(${JSON.stringify(context)}))`))
  const all = evaluate({ page: 'overview', scope: 'all', ids: ['hefei'], title: '成本结构与预算偏差' })
  expect(all).toContain('33,200')
  expect(all).not.toContain('天津：收入')
  const chartContexts = [
    { page: 'overview', scope: 'all', ids: ['hefei'], title: '累计回款' },
    { page: 'factory', factoryId: 'luan', title: '运行保障' },
    { page: 'equipment', factoryId: 'hefei', equipmentId: 'EQ-HF-01', title: '历史产出' },
    { page: 'equipment', factoryId: 'hefei', equipmentId: 'EQ-HF-01', title: '设备占用排期' },
  ]
  for (const context of chartContexts) {
    const charts: unknown = JSON.parse(String(window.eval(`JSON.stringify(window.HangyuPanelAnalysisCharts(${JSON.stringify(context)}))`)))
    if (!Array.isArray(charts)) throw new Error('缺少分析图表')
    expect(charts).toHaveLength(2)
    const entries: unknown[] = charts
    for (const chart of entries) {
      if (typeof chart !== 'object' || chart === null || !('spec' in chart)) throw new Error('图表结构错误')
      expect(parseChartSpec(chart.spec)).toBeTruthy()
    }
  }
  for (const id of ['hefei', 'luan', 'tianjin', 'nanchang']) {
    expect(evaluate({ page: 'factory', factoryId: id, title: '全年经营兑现' })).not.toMatch(/undefined|NaN/)
    expect(evaluate({ page: 'equipment', factoryId: id, title: '设备矩阵' })).not.toMatch(/undefined|NaN/)
  }
  document.body.innerHTML = '<section data-brain-panel="overview" data-executive-scope="all"><button data-exec-scope="hefei"></button><header class="ceo-section-head"><h2>成本结构与预算偏差</h2></header></section>'
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  vi.useFakeTimers()
  window.eval(await readFile(resolve(root, 'brain-panel-analysis.js'), 'utf8'))
  const open = () => { document.querySelector<HTMLButtonElement>('[data-panel-ai]')!.click() }
  open()
  expect(document.querySelector('[role="status"]')?.textContent).toContain('获取指标')
  expect(document.querySelectorAll('.panel-ai-cards article')).toHaveLength(0)
  vi.advanceTimersByTime(6900)
  expect(document.querySelectorAll('.panel-ai-cards article')).toHaveLength(0)
  vi.advanceTimersByTime(100)
  expect(document.querySelectorAll('.panel-ai-cards article')).toHaveLength(3)
  expect(document.querySelectorAll('[data-analysis-chart]')).toHaveLength(2)
  for (const chart of document.querySelectorAll<HTMLElement>('[data-analysis-chart]')) {
    expect(parseChartSpec(JSON.parse(chart.dataset.chartSpec!))).toBeTruthy()
  }
  expect(document.querySelector('.panel-ai-body')?.textContent).toContain('成本与盈利')
  expect(document.querySelector('.panel-ai-number')?.textContent).toContain('万元')
  expect(Array.from(document.querySelectorAll('.panel-ai-risk')).map(node => node.textContent)).toContain('超出')
  document.querySelector<HTMLButtonElement>('[data-panel-ai-close]')!.click()
  open()
  vi.advanceTimersByTime(2000)
  document.querySelector<HTMLButtonElement>('[data-panel-ai-close]')!.click()
  vi.advanceTimersByTime(7000)
  expect(document.querySelector('.panel-ai-dialog')).toBeNull()
  window.dispatchEvent(new Event('hangyu-executive-render'))
  expect(document.querySelectorAll('[data-panel-ai]')).toHaveLength(1)
})
