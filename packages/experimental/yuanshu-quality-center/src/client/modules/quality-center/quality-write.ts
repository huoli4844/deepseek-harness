/** 质量写操作入口：为检验结论、不合格处置与异常进展构造表单字段和请求体，不发起请求。 */
import { compactWriteBody, type BusinessWriteAction, type BusinessWriteField, type BusinessWriteValues } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { qualityNumber, qualityText } from './selectors.ts'

/** 质量写操作对象类型。 */
export type QualityWriteKind = 'inspection' | 'ncm' | 'exception'

/** 已核对云端 OpenAPI 的质量写权限编码。 */
export const QUALITY_WRITE_PERMISSIONS = {
  updateInspection: 'shaoshi.business.quality.inspections:update',
  updateException: 'shaoshi.business.quality.exceptions:update',
} as const

/** 写操作按钮文案，按质量对象类型区分。 */
export const QUALITY_WRITE_LABELS: Readonly<Record<QualityWriteKind, string>> = {
  inspection: '登记检验结论',
  ncm: '登记处置',
  exception: '更新异常进展',
}

/** 质量对象当前可用写操作或不可用原因。 */
export interface QualityActionView {
  readonly action?: BusinessWriteAction
  readonly hint?: string
}

function assertNever(value: never): never {
  throw new Error(`未知的质量写对象类型：${String(value)}`)
}

function positiveIntegerText(value: unknown): string | undefined {
  const text = qualityText(value).trim()
  return /^[1-9]\d*$/u.test(text) ? text : undefined
}

function nonNegativeNumberText(value: unknown): string | undefined {
  const number = qualityNumber(value)
  return number === undefined ? undefined : String(number)
}

function recordText(record: BusinessRecord, key: string): string {
  return qualityText(record[key]).trim()
}

function readNumber(values: BusinessWriteValues, name: string, label: string, integer = false): number | undefined {
  const raw = values[name]
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (text === '') return undefined
  const number = Number(text)
  if (!Number.isFinite(number) || number < 0 || (integer && (!Number.isInteger(number) || number < 1))) {
    throw new Error(`${label}必须是${integer ? '正整数' : '非负数'}。`)
  }
  return number
}

function requireNumber(values: BusinessWriteValues, name: string, label: string, integer = false): void {
  if (readNumber(values, name, label, integer) === undefined) throw new Error(`请填写${label}。`)
}

function fillInitialValues(required: Readonly<Record<string, string>>,
  optional: readonly (readonly [string, string | undefined])[]): Readonly<Record<string, string>> {
  const values: Record<string, string> = { ...required }
  for (const [name, value] of optional) {
    if (value !== undefined && value !== '') values[name] = value
  }
  return values
}

function inspectionAction(record: BusinessRecord, id: string): BusinessWriteAction {
  const code = recordText(record, 'code') || `检验记录 #${id}`
  const initialValues = fillInitialValues({
    arrival_id: positiveIntegerText(record.arrival_id) ?? '',
    inspected_qty: nonNegativeNumberText(record.inspected_qty) ?? '',
  }, [
    ['conclusion', recordText(record, 'conclusion')],
    ['defective_qty', nonNegativeNumberText(record.defective_qty)],
    ['status', recordText(record, 'status')],
    ['inspected_at', recordText(record, 'inspected_at')],
    ['remark', recordText(record, 'remark')],
  ])
  const fields: readonly BusinessWriteField[] = [
    { name: 'arrival_id', label: '到货记录标识', type: 'number', required: true, min: 1, step: '1' },
    { name: 'inspected_qty', label: '检验数量', type: 'number', required: true, min: 0, step: 'any' },
    { name: 'conclusion', label: '检验结论', type: 'text' },
    { name: 'defective_qty', label: '不合格数量', type: 'number', min: 0, step: 'any' },
    { name: 'status', label: '状态', type: 'text' },
    { name: 'inspected_at', label: '检验时间', type: 'text', placeholder: '带时区 ISO 时间' },
    { name: 'remark', label: '备注', type: 'textarea' },
  ]
  return {
    id: `inspection-update:${id}`,
    title: `登记检验结论 · ${code}`,
    description: '登记检验数量、不合格数量与检验结论；提交后由后台更新检验记录并重新读取质量数据。',
    submitLabel: '确认检验结论',
    successText: '检验结论已提交，正在重新读取质量数据。',
    note: '字段来自后台检验更新接口契约；检验结论与状态为后台字典字段，当前按原值填写，不自动生成未确认枚举。',
    permission: QUALITY_WRITE_PERMISSIONS.updateInspection,
    path: `/api/v1/apps/shaoshi/inspections/${id}`,
    method: 'PUT',
    fields,
    initialValues,
    buildBody: (values) => {
      requireNumber(values, 'arrival_id', '到货记录标识', true)
      requireNumber(values, 'inspected_qty', '检验数量')
      readNumber(values, 'defective_qty', '不合格数量')
      return compactWriteBody(values, ['arrival_id', 'inspected_qty', 'defective_qty'])
    },
  }
}

function ncmAction(record: BusinessRecord, id: string): BusinessWriteAction {
  const code = recordText(record, 'code') || `不合格品单 #${id}`
  const initialValues = fillInitialValues({
    defective_qty: nonNegativeNumberText(record.defective_qty) ?? '',
  }, [
    ['disposition', recordText(record, 'disposition')],
    ['disposition_qty', nonNegativeNumberText(record.disposition_qty)],
    ['severity', recordText(record, 'severity')],
    ['status', recordText(record, 'status')],
    ['deadline', recordText(record, 'deadline')],
    ['remark', recordText(record, 'remark')],
  ])
  const fields: readonly BusinessWriteField[] = [
    { name: 'defective_qty', label: '不合格数量', type: 'number', required: true, min: 0, step: 'any' },
    { name: 'disposition', label: '处置方式', type: 'text' },
    { name: 'disposition_qty', label: '处置数量', type: 'number', min: 0, step: 'any' },
    { name: 'severity', label: '严重程度', type: 'text' },
    { name: 'status', label: '状态', type: 'text' },
    { name: 'deadline', label: '截止时间', type: 'text' },
    { name: 'remark', label: '备注', type: 'textarea' },
  ]
  return {
    id: `ncm-update:${id}`,
    title: `登记处置 · ${code}`,
    description: '登记不合格数量、处置方式、处置数量与状态；提交后由后台更新不合格品单并重新读取质量数据。',
    submitLabel: '确认处置',
    successText: '不合格品处置已提交，正在重新读取质量数据。',
    note: '字段来自后台不合格品单更新接口契约；状态与严重程度为后台字典字段，当前按原值填写，不自动生成未确认枚举。',
    permission: QUALITY_WRITE_PERMISSIONS.updateException,
    path: `/api/v1/apps/shaoshi/ncm-orders/${id}`,
    method: 'PUT',
    fields,
    initialValues,
    buildBody: (values) => {
      requireNumber(values, 'defective_qty', '不合格数量')
      readNumber(values, 'disposition_qty', '处置数量')
      return compactWriteBody(values, ['defective_qty', 'disposition_qty'])
    },
  }
}

function exceptionAction(record: BusinessRecord, id: string): BusinessWriteAction {
  const title = recordText(record, 'title')
  const initialValues = fillInitialValues({ title }, [
    ['status', recordText(record, 'status')],
    ['severity', recordText(record, 'severity')],
    ['deadline', recordText(record, 'deadline')],
    ['description', recordText(record, 'description')],
    ['root_cause', recordText(record, 'root_cause')],
    ['correction_action', recordText(record, 'correction_action')],
    ['preventive_action', recordText(record, 'preventive_action')],
  ])
  const fields: readonly BusinessWriteField[] = [
    { name: 'title', label: '异常标题', type: 'text', required: true },
    { name: 'status', label: '状态', type: 'text' },
    { name: 'severity', label: '严重程度', type: 'text' },
    { name: 'deadline', label: '截止时间', type: 'text' },
    { name: 'description', label: '异常说明', type: 'textarea' },
    { name: 'root_cause', label: '根因', type: 'textarea' },
    { name: 'correction_action', label: '纠正措施', type: 'textarea' },
    { name: 'preventive_action', label: '预防措施', type: 'textarea' },
  ]
  return {
    id: `exception-update:${id}`,
    title: `更新异常进展 · ${title || `质量异常 #${id}`}`,
    description: '更新异常标题、状态、根因、纠正与预防措施；提交后由后台更新质量异常并重新读取质量数据。',
    submitLabel: '确认更新',
    successText: '质量异常进展已提交，正在重新读取质量数据。',
    note: '字段来自后台质量异常更新接口契约；状态为后台字典字段，当前按原值填写，不自动生成未确认枚举。',
    permission: QUALITY_WRITE_PERMISSIONS.updateException,
    path: `/api/v1/apps/shaoshi/quality-exceptions/${id}`,
    method: 'PUT',
    fields,
    initialValues,
    buildBody: (values) => {
      if (typeof values.title !== 'string' || values.title.trim() === '') throw new Error('请填写异常标题。')
      return compactWriteBody(values)
    },
  }
}

/**
 * 根据质量对象类型与原始记录决定可用写操作；缺少记录标识或必填字段时返回字段待确认说明。
 * @param kind - 质量对象类型：检验记录、不合格品单或质量异常。
 * @param record - 后台返回的原始业务记录。
 * @returns 可交给通用写弹窗的动作，或不可提交的原因说明。
 */
export function qualityActionView(kind: QualityWriteKind, record: BusinessRecord): QualityActionView {
  const id = positiveIntegerText(record.id)
  if (id === undefined) return { hint: '字段待确认：记录缺少有效标识，暂不可提交写操作。' }
  switch (kind) {
    case 'inspection':
      if (positiveIntegerText(record.arrival_id) === undefined || nonNegativeNumberText(record.inspected_qty) === undefined) {
        return { hint: '字段待确认：缺少到货记录标识或检验数量，暂不可登记检验结论。' }
      }
      return { action: inspectionAction(record, id) }
    case 'ncm':
      if (nonNegativeNumberText(record.defective_qty) === undefined) {
        return { hint: '字段待确认：缺少不合格数量，暂不可登记处置。' }
      }
      return { action: ncmAction(record, id) }
    case 'exception':
      if (recordText(record, 'title') === '') return { hint: '字段待确认：缺少异常标题，暂不可更新异常进展。' }
      return { action: exceptionAction(record, id) }
    default:
      return assertNever(kind)
  }
}
