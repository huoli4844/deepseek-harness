/** 人力单据资源投影：校验 schema 解析、字典翻译与摘要卡片。 */
import { expect, it } from 'vitest'
import { HR_RESOURCE_GROUPS } from '../src/client/modules/human-center/hr-resource-model.ts'
import { hrResourceCards, parseHrSchemaMap } from '../src/client/modules/human-center/hr-resource-viewmodel.ts'

it('员工与合同资源组移除生命周期入口，默认打开劳动合同', () => {
  const employee = HR_RESOURCE_GROUPS.find(group => group.tab === 'employee')
  expect(employee?.defaultResource).toBe('contracts')
  expect(employee?.resources.map(item => item.id)).toEqual(['contracts', 'probation-reviews', 'employee-changes', 'salary-bands'])
  expect(HR_RESOURCE_GROUPS.map(group => group.tab)).toEqual(['recruit', 'employee', 'performance', 'payroll', 'exit'])
})

it('从 schema 生成摘要卡片并翻译字典枚举与引用中文名', () => {
  const parsed = parseHrSchemaMap({
    contracts: {
      title: '劳动合同', description: '合同台账', status_field: 'status',
      states: ['ACTIVE', 'OVERDUE'],
      status_labels: [{ value: 'ACTIVE', label: '生效中' }, { value: 'OVERDUE', label: '已到期' }],
      field_defs: [
        { name: 'contract_no', title: '合同编号', type: 'string' },
        { name: 'employee_id', title: '员工', type: 'integer' },
        { name: 'contract_type', title: '合同类型', type: 'string', enum: [{ value: 'FIXED_TERM', label: '固定期限' }] },
        { name: 'status', title: '状态', type: 'string' },
      ],
    },
  })
  const contracts = parsed.contracts
  expect(contracts).toBeDefined()
  if (contracts === undefined) return
  const model = hrResourceCards(contracts, [
    { id: 7, contract_no: 'HT-1', employee_id: 9, contract_type: 'FIXED_TERM', status: 'ACTIVE', _reference_labels: { employee_id: '张三' } },
  ])
  const card = model.cards[0]
  expect(card?.heading).toBe('HT-1')
  expect(card?.statusLabel).toBe('生效中')
  expect(card?.fields).toEqual([
    { label: '员工', value: '张三' },
    { label: '合同类型', value: '固定期限' },
  ])
  expect(model.statusOptions).toEqual([
    { value: '', label: '全部状态' }, { value: 'ACTIVE', label: '生效中' }, { value: 'OVERDUE', label: '已到期' },
  ])
})

it('schema 缺失时只展示记录键与值，不把空值显示为零', () => {
  const model = hrResourceCards(undefined, [{ id: 1, name: '测试', count: 0, empty: null }])
  expect(model.cards[0]?.heading).toBe('记录 #1')
  expect(model.cards[0]?.fields).toEqual([{ label: 'name', value: '测试' }, { label: 'count', value: '0' }])
  expect(model.statusOptions).toEqual([])
})
