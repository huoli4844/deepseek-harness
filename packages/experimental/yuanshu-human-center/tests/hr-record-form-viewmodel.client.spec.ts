/** 人力单据表单视图模型：可写字段过滤、状态流转与输入值转换。 */
import { expect, it } from 'vitest'
import {
  hrEditableFields, hrInputValue, hrPayloadValue, hrStatusActions, hrStatusFlow,
} from '../src/client/modules/human-center/hr-record-form-viewmodel.ts'
import { parseHrSchemaMap } from '../src/client/modules/human-center/hr-resource-viewmodel.ts'

it('解析 schema 的可写字段、流转规则、默认状态与关联元数据', () => {
  const parsed = parseHrSchemaMap({
    offers: {
      title: '录用单', description: '', status_field: 'status', default_status: 'DRAFT',
      fields: ['candidate_id', 'status'],
      transitions: ['DRAFT', 'DRAFT>PENDING_APPROVAL', 'PENDING_APPROVAL>APPROVED'],
      states: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'],
      status_labels: [{ value: 'DRAFT', label: '草稿' }, { value: 'PENDING_APPROVAL', label: '待审批' }, { value: 'APPROVED', label: '已批准' }],
      field_defs: [
        { name: 'candidate_id', title: '候选人', type: 'integer', widget: 'reference',
          reference: { domain: 'candidates', backfill: ['position_id'] } },
        { name: 'approval_level', title: '审批级别', type: 'string' },
        { name: 'status', title: '状态', type: 'string' },
      ],
    },
    'salary-bands': {
      title: '岗位薪酬带宽', description: '', status_field: '', fields: [],
      field_defs: [
        { name: 'job_grade', title: '职级', type: 'string', widget: 'reference',
          reference: { domain: 'sys_job_grades', text: true } },
      ],
    },
  })
  const offers = parsed.offers
  const salaryBands = parsed['salary-bands']
  expect(offers?.defaultStatus).toBe('DRAFT')
  expect(offers?.transitions).toEqual(['DRAFT', 'DRAFT>PENDING_APPROVAL', 'PENDING_APPROVAL>APPROVED'])
  expect(offers?.fields.find(field => field.name === 'candidate_id')).toMatchObject({
    writable: true, reference: 'candidates', referenceBackfill: ['position_id'],
  })
  expect(offers?.fields.find(field => field.name === 'approval_level')?.writable).toBe(false)
  expect(salaryBands?.fields[0]).toMatchObject({ writable: false, referenceText: true })
  expect(hrEditableFields(offers).map(field => field.name)).toEqual(['candidate_id', 'status'])
  expect(hrEditableFields(salaryBands).map(field => field.name)).toEqual([])
})

it('按状态流转规则限制编辑态可选状态并识别受保护状态', () => {
  const parsed = parseHrSchemaMap({
    offers: {
      title: '录用单', description: '', status_field: 'status', default_status: 'DRAFT',
      fields: ['candidate_id', 'status'],
      transitions: ['DRAFT', 'DRAFT>PENDING_APPROVAL', 'PENDING_APPROVAL>APPROVED'],
      states: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'],
      status_labels: [{ value: 'DRAFT', label: '草稿' }, { value: 'PENDING_APPROVAL', label: '待审批' }, { value: 'APPROVED', label: '已批准' }],
      field_defs: [
        { name: 'candidate_id', title: '候选人', type: 'integer' },
        { name: 'status', title: '状态', type: 'string' },
      ],
    },
  })
  const schema = parsed.offers
  const draft = hrStatusFlow(schema, { id: 1, status: 'DRAFT' })
  expect(draft.restricted).toBe(true)
  expect(draft.protectedState).toBe(false)
  expect(draft.options).toEqual([{ value: 'DRAFT', label: '草稿' }, { value: 'PENDING_APPROVAL', label: '待审批' }])
  const pending = hrStatusFlow(schema, { id: 2, status: 'PENDING_APPROVAL' })
  expect(pending.protectedState).toBe(true)
  expect(pending.options).toEqual([{ value: 'PENDING_APPROVAL', label: '待审批' }, { value: 'APPROVED', label: '已批准' }])
  const approved = hrStatusFlow(schema, { id: 3, status: 'APPROVED' })
  expect(approved.protectedState).toBe(true)
  expect(approved.options).toEqual([{ value: 'APPROVED', label: '已批准' }])
  expect(hrStatusFlow(schema, undefined).restricted).toBe(true)
  expect(hrStatusActions(schema, { id: 1, status: 'DRAFT' })).toEqual([{ value: 'PENDING_APPROVAL', label: '待审批' }])
  expect(hrStatusActions(schema, { id: 2, status: 'PENDING_APPROVAL' })).toEqual([{ value: 'APPROVED', label: '已批准' }])
  expect(hrStatusActions(schema, { id: 3, status: 'APPROVED' })).toEqual([])
  expect(hrStatusActions(schema, undefined)).toEqual([])
  expect(hrStatusActions(undefined, { id: 4, status: 'DRAFT' })).toEqual([])
})

it('转换日期、月份、数字与布尔输入，并保持空值含义', () => {
  const dateField = { name: 'start_date', title: '起始日', type: 'string', widget: 'date', enumLabels: {} }
  const monthField = { name: 'period', title: '月份', type: 'string', widget: 'month', enumLabels: {} }
  const datetimeField = { name: 'signed_at', title: '签署时间', type: 'string', widget: 'datetime', enumLabels: {} }
  const numberField = { name: 'amount', title: '金额', type: 'integer', widget: 'number', enumLabels: {}, min: 0, max: 100 }
  const boolField = { name: 'flag', title: '标志', type: 'boolean', widget: 'switch', enumLabels: {} }
  expect(hrInputValue(monthField, '2026-12')).toBe('2026-12')
  expect(hrInputValue(datetimeField, '2026-12-01 09:30:00')).toBe('2026-12-01T09:30')
  expect(hrInputValue({ ...dateField, type: 'object' }, { a: 1 })).toBe('{"a":1}')
  expect(hrInputValue(boolField, true)).toBe('true')
  expect(hrPayloadValue(datetimeField, '2026-12-01T09:30')).toEqual({ value: '2026-12-01 09:30:00' })
  expect(hrPayloadValue(numberField, '5')).toEqual({ value: 5 })
  expect(hrPayloadValue(numberField, '1.5')).toEqual({ error: '金额 需要填写整数。' })
  expect(hrPayloadValue({ ...numberField, max: 10 }, '11')).toEqual({ error: '金额 不能大于 10。' })
  expect(hrPayloadValue(boolField, 'false')).toEqual({ value: false })
})
