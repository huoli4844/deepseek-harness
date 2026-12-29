/** 质量统计验证真实零值、完整数量、处置去重、北京日期、关联集合与不可用状态，不依赖网络。 */
import { expect, it } from 'vitest'
import { qualityBoard } from '../src/client/modules/quality-center/viewmodel.ts'
import { qualityDate, qualityDispositions, qualityMonths } from '../src/client/modules/quality-center/selectors.ts'
import { qualityDetailRows, qualityMetricHint, qualityStateLabel } from '../src/client/modules/quality-center/presentation.ts'
import { QUALITY_QUICK_LINKS, qualityAttentionLedger } from '../src/client/modules/quality-center/quality-navigation.ts'
import type { QualityRead, QualitySnapshot, QualityRecord } from '../src/client/modules/quality-center/model.ts'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

const now = new Date('2026-12-04T12:00:00+08:00')
const ready = (...rows: QualityRecord[]): QualityRead => ({ state: 'ready', rows })
const empty: QualitySnapshot = { inspections: ready(), 'ncm-orders': ready(), 'quality-exceptions': ready(),
  'inspection-plans': ready(), arrivals: ready(), identity: { state: 'ready', userId: 7 } }
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key
const find = (snapshot: QualitySnapshot | undefined, id: string) => {
  const board = qualityBoard(snapshot, now, 'six-months')
  return [...board.kpis, ...board.charts, ...board.risks].find(item => item.id === id)!
}
it('真实空集合显示零，比例无样本；未开放关注项保持占位而不是零', () => {
  expect(find(empty, 'records').value).toBe(0)
  expect(find(empty, 'inspected').value).toBe(0)
  expect(find(empty, 'completion').state).toBe('empty')
  expect(find(empty, 'openExceptions').value).toBe(0)
  for (const id of ['capa', 'concession']) {
    expect(find(empty, id).state).toBe('unsupported')
    expect(find(empty, id).value).toBeUndefined()
  }
  expect(find(empty, 'tasks')).toBeUndefined()
  expect(find(undefined, 'records').state).toBe('loading')
})
it('记录数、检验件数和不合格件数口径分离，北京月份跨日正确', () => {
  const data = { ...empty, inspections: ready({ id: 1, inspected_qty: '12.25', defective_qty: '0.25',
    created_at: '2026-11-30T16:01:00Z', status: 'completed', conclusion: 'FAILED' }) }
  expect(find(data, 'records').value).toBe(1)
  expect(find(data, 'inspected').value).toBe(12.25)
  const points = find(data, 'defectiveTrend').points
  expect(points.find(item => item.label === '2026-11')?.value).toBe(0)
  expect(points.find(item => item.label === '2026-12')?.value).toBe(0.25)
  expect(find(data, 'completion').value).toBe(100)
  expect(find(data, 'conclusions').points[0]?.value).toBe(1)
})
it('字段缺失、非法数量、无时区时间和未知状态不默认为零或未完成', () => {
  const data = { ...empty, inspections: ready({ id: 1, inspected_qty: null, defective_qty: -1,
    created_at: '2026-12-01 12:00:00', status: 'new_future_status' }) }
  expect(find(data, 'inspected').state).toBe('missing')
  expect(find(data, 'defectiveTrend').state).toBe('missing')
  expect(find(data, 'completion').state).toBe('missing')
  expect(qualityDate('2026-02-30')).toBeUndefined()
  expect(qualityDate('2026-11-30T16:00:00Z')).toBe('2026-12-01')
})
it('近六个月可跨年，本年度只包含北京年初至当前月', () => {
  expect(qualityMonths(new Date('2027-01-01T00:00:00+08:00'), 'six-months')).toEqual([
    '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01',
  ])
  expect(qualityMonths(new Date('2027-01-01T00:00:00+08:00'), 'year')).toEqual(['2027-01'])
})
it('处置数量优先明细，不重复计算单头；同一单多行只下钻一次', () => {
  const record = { resource: 'ncm-orders' as const, record: { id: 1, defective_qty: 10,
    disposition: 'scrap', disposition_qty: 10, items: [
      { disposition: 'rework', quantity: 2 }, { disposition: 'rework', quantity: 3 }, { disposition: 'return', quantity: 5 },
    ] } }
  const points = qualityDispositions([record])!
  expect(points.map(item => [item.label, item.value])).toEqual([['rework', 5], ['return', 5]])
  expect(points[0]?.records).toHaveLength(1)
  expect(qualityDispositions([{ ...record, record: { ...record.record, defective_qty: 9 } }])).toBeUndefined()
  expect(qualityDispositions([{ resource: 'ncm-orders', record: { id: 1, disposition: 'rework' } }])).toBeUndefined()
})
it('风险按北京日期判断，今天不计逾期，已结束记录排除', () => {
  const data = { ...empty, 'quality-exceptions': ready(
    { id: 1, status: 'open', deadline: '2026-12-04' }, { id: 2, status: 'processing', deadline: '2026-12-03' },
    { id: 3, status: 'closed', deadline: '2026-12-01' }, { id: 4, status: 'open', deadline: '2026-12-11' },
    { id: 5, status: 'open', deadline: null },
  ) }
  expect(find(data, 'openExceptions').value).toBe(4)
  expect(find(data, 'dueExceptions').value).toBe(2)
  expect(find(data, 'overdueExceptions').records.map(item => item.record.id)).toEqual([2])
})
it('未关闭质量异常只统计状态可确认未关闭的记录，未知或缺失状态返回口径待核实', () => {
  for (const row of [{ id: 1, status: 'new_future_status', deadline: '2026-12-04' }, { id: 1, deadline: '2026-12-04' }]) {
    const data = { ...empty, 'quality-exceptions': ready(row) }
    expect(find(data, 'openExceptions').state).toBe('missing')
    expect(find(data, 'openExceptions').value).toBeUndefined()
  }
  const mixed = { ...empty, 'quality-exceptions': ready(
    { id: 1, status: 'open', deadline: '2026-12-04' }, { id: 2, status: 'unknown_status', deadline: '2026-12-04' },
  ) }
  expect(find(mixed, 'openExceptions').state).toBe('missing')
  expect(find(mixed, 'openExceptions').value).toBeUndefined()
})
it('关联概览不把其他到货和其他检验的异常混入；不生成虚假漏斗百分比', () => {
  const data = { ...empty, arrivals: ready({ id: 1 }), inspections: ready(
    { id: 1, arrival_id: 1 }, { id: 2, arrival_id: 9 }),
  'quality-exceptions': ready({ id: 1, inspection_id: 1, status: 'closed' }, { id: 2, inspection_id: 2, status: 'open' }) }
  expect(find(data, 'flow').points.map(item => item.value)).toEqual([1, 1, 1, 1])
  expect(find(data, 'flow').value).toBeUndefined()
})
it('单来源拒绝不掩盖其他来源，明细跨表同主键保留、重复引用去重', () => {
  expect(find({ ...empty, inspections: { state: 'denied' } }, 'inspected').state).toBe('denied')
  expect(find({ ...empty, inspections: { state: 'denied' } }, 'exceptions').value).toBe(0)
  const record = { resource: 'inspections' as const, record: { id: 1, code: 'A', conclusion: 'FAILED', created_at: '2026-12-01T00:00:00Z' } }
  const rows = qualityDetailRows([record, record, { resource: 'ncm-orders', record: { id: 1, code: 'B' } }], t,
    { key: 'code', direction: 'desc' })
  expect(rows).toHaveLength(2)
  expect(rows[0]?.cells.code).toBe('B')
  expect(rows[1]?.cells.conclusion).toBe('不合格')
  expect(rows[1]?.cells.created).toBe('2026-12-01 08:00')
})
it('状态、指标说明与关注项下钻目标使用业务文案和明确台账', () => {
  for (const state of ['loading', 'ready', 'denied', 'failure', 'missing', 'unsupported', 'empty'] as const) {
    expect(qualityStateLabel(state)).not.toMatch(/待接入|字段/u)
  }
  expect(qualityStateLabel('unsupported')).toBe('暂未开放数据')
  expect(qualityMetricHint('capa', t)).not.toMatch(/（C）|接口/u)
  expect(qualityMetricHint('concession', t)).not.toMatch(/（C）|接口/u)
  expect(qualityAttentionLedger('overdueExceptions')).toEqual({ tab: 'issues', view: 'exceptions' })
  expect(qualityAttentionLedger('overdueNcm')).toEqual({ tab: 'issues', view: 'ncm' })
  expect(qualityAttentionLedger('capa')).toEqual({ tab: 'closure', view: 'capa' })
  expect(qualityAttentionLedger('records')).toBeUndefined()
  expect(QUALITY_QUICK_LINKS.some(link => link.target.kind === 'analysis')).toBe(true)
  expect(QUALITY_QUICK_LINKS.some(link => link.target.kind === 'ledger'
    && link.target.target.tab === 'inspections' && link.target.target.view === 'records')).toBe(true)
})
