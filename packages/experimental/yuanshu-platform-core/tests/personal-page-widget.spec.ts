/** 宿主与客户端共用卡片校验，缺省标识可生成，非法输入不回报成功。 */
import { expect, it } from 'vitest'
import { normalizePersonalWidget, preparePersonalWidgets } from '../src/business-forms/personal-page-widget.ts'
const card = { type: 'data-query', path: '/api/v1/apps/shaoshi/projects', view: 'bar', columns: ['stage'], params: { page_size: 100 } }
it('为缺省标识生成唯一值，并将数字查询参数归一化', () => {
  expect(preparePersonalWidgets([card], () => 'generated')).toEqual([{ ...card, id: 'generated', params: { page_size: '100' } }])
  expect(normalizePersonalWidget({ ...card, id: 'one', groupBy: 'stage' })).toBeTruthy()
})
it.each([null, {}, { ...card, path: 'https://other.test' }, { ...card, view: 'unknown' }, { ...card, groupBy: '../bad' },
  { ...card, columns: ['stage'], script: 'run' }])('拒绝非法卡片：%j', (value) => {
  expect(() => preparePersonalWidgets([value], () => 'generated')).toThrow('卡片')
})
it('重复标识和超过十张卡片不允许静默过滤或截断', () => {
  expect(() => preparePersonalWidgets([{ ...card, id: 'one' }, { ...card, id: 'one' }], () => 'new')).toThrow('重复')
  expect(() => preparePersonalWidgets(Array.from({ length: 11 }, () => card), () => 'new')).toThrow('数量')
})
