/** 供应商类型与准入状态标签：字典优先、中文回退，编辑表单保留下拉原值。 */
import { describe, expect, it } from 'vitest'
import type { ProcurementDictionaries } from '../src/client/modules/procurement-center/dashboard-model.ts'
import { supplierEditAction } from '../src/client/modules/procurement-center/procurement-write.ts'
import type { ProcurementListItem } from '../src/client/modules/procurement-center/procurement-workspace.ts'
import { admissionStatusLabel, admissionStatusOptions, supplierTypeLabel,
  supplierTypeOptions } from '../src/client/modules/procurement-center/supplier-labels.ts'

const dictionaries: ProcurementDictionaries = {
  ss_supplier_type: { ycl: '原材料类', material: '物料供应' },
  shaoshi_admission_status: { pending: '待审批', approved: '已批准' },
}

const supplier: ProcurementListItem = {
  id: '301', title: '测试供应商', status: '待审批', statusValue: 'pending', statusTone: 'warn',
  summary: '', meta: '', fields: [], searchText: '', promptContext: '',
  record: { id: 301, code: 'SUP-1', name: '测试供应商', supplier_type: 'ycl', admission_status: 'pending' },
}

describe('供应商标签字典', () => {
  it('后台字典缺失时使用完整的已核实中文含义，不显示原始英文编码', () => {
    expect(supplierTypeLabel('ycl')).toBe('原材料类')
    expect(supplierTypeLabel('third_party_testing')).toBe('第三方测试机构')
    expect(supplierTypeLabel('material')).toBe('物料供应')
    expect(admissionStatusLabel('reviewing')).toBe('评审中')
    expect(admissionStatusLabel('blacklist')).toBe('黑名单')
    expect(admissionStatusLabel('pending')).toBe('待处理/待审批')
    expect(supplierTypeLabel('unknown_code')).toBe('未知类型')
  })

  it('后台字典优先于本地回退，并在下拉选项中保留原值', () => {
    expect(supplierTypeLabel('material', dictionaries)).toBe('物料供应')
    expect(admissionStatusLabel('pending', dictionaries)).toBe('待审批')
    expect(supplierTypeOptions(dictionaries)).toEqual([
      { value: 'ycl', label: '原材料类' }, { value: 'material', label: '物料供应' },
    ])
    expect(admissionStatusOptions(dictionaries)).toEqual([
      { value: 'pending', label: '待审批' }, { value: 'approved', label: '已批准' },
    ])
  })

  it('供应商编辑表单的类型与准入状态为下拉框，初始值与提交值保持后台原值', () => {
    const action = supplierEditAction(supplier, dictionaries)
    const supplierType = action.fields.find(field => field.name === 'supplier_type')
    const admissionStatus = action.fields.find(field => field.name === 'admission_status')
    expect(supplierType?.type).toBe('select')
    expect(admissionStatus?.type).toBe('select')
    expect(supplierType?.options).toContainEqual({ value: 'ycl', label: '原材料类' })
    expect(admissionStatus?.options).toContainEqual({ value: 'pending', label: '待审批' })
    expect(action.initialValues?.supplier_type).toBe('ycl')
    expect(action.initialValues?.admission_status).toBe('pending')
    expect(action.buildBody(action.initialValues ?? {})).toMatchObject({
      code: 'SUP-1', name: '测试供应商', supplier_type: 'ycl', admission_status: 'pending',
    })
  })

  it('当前记录的值不在字典中时仍保留原值并显示中文占位', () => {
    const action = supplierEditAction({
      ...supplier,
      record: { ...supplier.record, supplier_type: 'legacy_type', admission_status: 'legacy_status' },
    }, dictionaries)
    const supplierType = action.fields.find(field => field.name === 'supplier_type')
    const admissionStatus = action.fields.find(field => field.name === 'admission_status')
    expect(supplierType?.options).toContainEqual({ value: 'legacy_type', label: '未知类型' })
    expect(admissionStatus?.options).toContainEqual({ value: 'legacy_status', label: '未知状态' })
  })
})
