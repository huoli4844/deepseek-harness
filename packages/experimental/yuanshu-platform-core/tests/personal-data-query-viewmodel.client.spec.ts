/** 客户端真实字段分布和数值对比的纯计算，不用编号冒充指标，不访问网络。 */
import { expect, it } from 'vitest'
import { widgetBar, widgetStats } from '../src/client/modules/personal-pages/data-query-viewmodel.ts'
import type { PersonalWidget } from '../src/client/modules/personal-pages/model.ts'
const widget: PersonalWidget = { id: 'stage', type: 'data-query', path: '/api/v1/apps/shaoshi/projects', view: 'bar', columns: ['stage'] }
const rows = ['initiation', 'execution', 'closure', ...Array.from({ length: 8 }, () => 'initiation'), 'execution']
  .map((stage, id) => ({ id: id + 1, stage }))
it('报告中的十二项目按阶段绘制三根柱，不能回退逐行表格', () => {
  expect(widgetBar(widget, rows, key => key)).toMatchObject({ kind: 'bar', data: {
    labels: ['initiation', 'execution', 'closure'], series: [{ name: '数量', values: [9, 2, 1] }],
  } })
})
it('显式分组适用数字或状态字段，空值单独计数；不存在字段明确失败', () => {
  expect(widgetBar({ ...widget, groupBy: 'risk' }, [{ risk: 0 }, { risk: 0 }, { risk: 1 }, { risk: null }], key => key))
    .toMatchObject({ data: { series: [{ values: [2, 1, 1] }] } })
  expect(() => widgetBar(widget, [{ id: 2, name: 'project' }], key => key)).toThrow('分组字段')
})
it('数值对比保留原值，统计包含所有页记录且无数值不补零', () => {
  const data = [{ id: 1, name: 'A', hours: 2 }, { id: 2, name: 'B', hours: 5 }]
  expect(widgetBar({ ...widget, columns: ['name', 'hours'] }, data, key => key)).toMatchObject({ data: {
    labels: ['B', 'A'], series: [{ name: 'hours', values: [5, 2] }],
  } })
  expect(widgetStats({ ...widget, aggregate: 'count' }, [], 0)).toEqual([{ key: 'total', value: 0 }])
  expect(widgetStats({ ...widget, aggregate: 'sum', columns: ['hours'] }, data, 2)).toEqual([{ key: 'hours', value: 7 }])
  expect(widgetStats({ ...widget, aggregate: 'sum', columns: ['missing'] }, data, 2)).toEqual([])
})
