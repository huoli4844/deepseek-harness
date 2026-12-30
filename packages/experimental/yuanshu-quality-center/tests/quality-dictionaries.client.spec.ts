/** 质量字段字典回归：检验类型、异常分类与状态优先使用字段字典，并在字典缺失时回退中文兜底。 */
import { expect, it } from 'vitest'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityDictionaries, QualitySnapshot } from '../src/client/modules/quality-center/model.ts'
import { buildQualityWorkspace } from '../src/client/modules/quality-center/quality-workspace.ts'
import { qualityDetailRows, qualityFieldLabel } from '../src/client/modules/quality-center/presentation.ts'

const t = ((key: string, params?: Record<string, string>) => {
  const template = zh[key as keyof typeof zh] ?? key
  return params === undefined ? template : template.replace(/\{(\w+)\}/gu, (match: string, name: string) => params[name] ?? match)
}) as never

const baseDictionaries: QualityDictionaries = {
  ss_inspection_type: {}, shaoshi_status_131: {}, shaoshi_status_76: {}, ss_incoming_inspection_conclusion: {},
  ss_nonconformance_status: {}, ss_quality_severity: {}, qwh_ncm_disposition_method: {}, ss_ncm_defect_type: {},
  ss_quality_exception_status: {}, ss_quality_exception_category: {}, shaoshi_inspection_status: {},
}

const empty = { state: 'ready', rows: [] } as const

it('质量列表、明细与图表按字段字典显示中文，字典缺失时回退字段级中文', () => {
  const snapshot: QualitySnapshot = {
    inspections: { state: 'ready', rows: [{
      id: 1, code: 'INSP-1', inspection_type: 'incoming', status: 'pending', conclusion: 'pending',
    }] },
    'inspection-plans': empty, 'ncm-orders': empty,
    'quality-exceptions': { state: 'ready', rows: [{
      id: 2, code: 'EXC-1', title: '来料异常', category: 'incoming', status: 'closed', severity: 'major',
    }] },
    arrivals: empty,
    identity: { state: 'ready', userId: 7 },
    dictionaries: {
      ...baseDictionaries,
      ss_inspection_type: { incoming: '来料检验' },
      shaoshi_status_131: { pending: '待检验' },
      ss_incoming_inspection_conclusion: { pending: '待判定' },
      ss_quality_exception_status: { closed: '已关闭' },
      ss_quality_exception_category: { incoming: '来料' },
      ss_quality_severity: { major: '重大' },
    },
  }
  const workspace = buildQualityWorkspace(snapshot, t)
  expect(workspace.inspections[0]?.meta).toContain('来料检验')
  expect(workspace.inspections[0]?.fields).toContainEqual({ label: '检验类型', value: '来料检验' })
  expect(workspace.exceptions[0]?.meta).toContain('分类：来料')
  expect(workspace.exceptions[0]?.fields).toContainEqual({ label: '分类', value: '来料' })

  const rows = qualityDetailRows([{ resource: 'inspections', record: snapshot.inspections.state === 'ready' ? snapshot.inspections.rows[0] ?? {} : {} }],
    t, { key: 'code', direction: 'asc' }, snapshot.dictionaries)
  expect(rows[0]?.cells.status).toBe('待检验')
  expect(rows[0]?.cells.conclusion).toBe('待判定')

  expect(qualityFieldLabel('incoming', 'ss_inspection_type', t)).toBe('来料检验')
  expect(qualityFieldLabel('process', 'ss_quality_exception_category', t)).toBe('性能测试')
  expect(qualityFieldLabel('major', 'ss_quality_severity', t)).toBe('重大')
})
