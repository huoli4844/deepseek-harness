// @vitest-environment jsdom
/** 验证监控有界采样、隐藏停止重绘和彩色实时曲线，不请求后台。 */
import { readFile } from 'node:fs/promises'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { parseChartSpec } from '../../yuanshu-workbench/src/client/charts/model.ts'
import { chartOptions } from '../../yuanshu-workbench/src/client/charts/viewmodel.ts'

beforeEach(async () => {
  document.body.innerHTML = '<section><div data-nn-window="monitor"><div data-nn-monitor-summary></div><div data-neural-metric="monitor"><div></div></div></div></section>'
  for (const name of ['catalog', 'monitor']) {
    window.eval(await readFile('packages/experimental/yuanshu-hangyu/demo/brain/brain-neural-' + name + '.js', 'utf8'))
  }
})
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks() })

it('长时间运行只保留最近六十个采样，彩色面积曲线关闭更新过渡', () => {
  const json: unknown = window.eval('JSON.stringify((function(){var api=window.HangyuNeuralMonitor,state=api.create(window.HangyuNeuralCatalog.agents);'
    + 'for(var i=0;i<600;i++){api.collect(state,{access:true});api.sample(state,1796601600000+i*1000);}'
    + 'return {spec:api.chart(state,"traffic","main"),length:state.samples.length,total:state.received};})())')
  const result: unknown = JSON.parse(String(json))
  expect(result).toMatchObject({ length: 60, total: 600 })
  if (!result || typeof result !== 'object' || !('spec' in result)) throw new Error('缺少曲线数据')
  const spec = parseChartSpec(result.spec)
  const options = chartOptions(spec, ['#35e0ff', '#b18cff'])
  expect(options).toMatchObject({ animation: false, series: [
    { areaStyle: { color: '#35e0ff', opacity: 0.14 } }, { lineStyle: { color: '#b18cff' } },
  ] })
})

it('隐藏监控窗继续采样，但不向图表发送重绘', () => {
  const graph = document.querySelector('[data-neural-metric="monitor"] > div')!
  const update = vi.fn(); graph.addEventListener('chart-data-update', update)
  window.eval('window.testMonitor=window.HangyuNeuralMonitor.mount(document.querySelector("section"),window.HangyuNeuralCatalog.agents);'
    + 'window.testMonitor.sample(1796601600000)')
  expect(update).toHaveBeenCalledTimes(1)
  document.querySelector<HTMLElement>('[data-nn-window="monitor"]')!.hidden = true
  window.eval('window.testMonitor.sample(1796601601000)')
  expect(update).toHaveBeenCalledTimes(1)
  window.eval('window.testMonitor.dispose()')
})
