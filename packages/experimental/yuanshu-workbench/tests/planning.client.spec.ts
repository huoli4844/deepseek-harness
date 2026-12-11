/** 周产能与成本条的共享契约测试；不启动图表引擎、不读取业务事实。 */
import { expect, it } from 'vitest'
import { parseChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'
import { chartOptions } from '../../yuanshu-doclib/src/client/charts/viewmodel.ts'

const palette = ['cyan', 'green', 'orange', 'red', 'blue']
it('成本构成条的序列同栈，金额合计与横轴上限一致', () => {
  const spec = parseChartSpec({ kind: 'cost-strip', title: '单件成本', unit: '元/件',
    items: [{ name: '材料', value: 70 }, { name: '人工', value: 30 }] })
  const option = chartOptions(spec, palette)
  expect(option).toMatchObject({ xAxis: { max: 100 },
    series: [{ name: '材料', stack: 'cost', data: [70] }, { name: '人工', stack: 'cost', data: [30] }] })
})
it('周产能格校验相同周数及基准和新增不超产能', () => {
  const spec = { kind: 'capacity-weeks', title: '周产能', weeks: ['W1', 'W2'],
    rows: [{ name: '合肥', capacity: 100, baseline: [80, 70], inserted: [20, 10] }] }
  expect(() => parseChartSpec(spec)).not.toThrow()
  expect(() => parseChartSpec({ ...spec, rows: [{ ...spec.rows[0], inserted: [21, 10] }] })).toThrow('排产超过产能')
  expect(() => parseChartSpec({ ...spec, weeks: ['W1'] })).toThrow('周产能数组长度')
  expect(chartOptions(parseChartSpec(spec), palette)).toMatchObject({
    xAxis: { data: ['W1', 'W2'] }, series: [{ data: [[0, 0, 0.8, 0.2], [1, 0, 0.7, 0.1]] }],
  })
})
