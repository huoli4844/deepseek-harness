/** 供应商档案类型与准入状态标签：优先使用后台字典，字典未就绪时使用已核实的正式中文含义。 */
import type { ProcurementDictionaries } from './dashboard-model.ts'

/** 供应商类型字典缺失时的正式中文含义，键为后台存储值。 */
export const SUPPLIER_TYPE_LABELS: Readonly<Record<string, string>> = {
  ycl: '原材料类', jjgl: '机加工类', rcljbcll: '热处理及表处理类', zzjdzl: '铸造及锻造类',
  fcjbzjl: '辅材及标准件类', cpsbjpjl: '成品设备及配件类', jsfw: '技术服务', dzdl: '电子电路',
  material: '物料供应', service: '服务', outsourcing: '外协', equipment: '设备', other: '其他',
  manufacturer: '生产商', trader: '贸易商', distributor: '经销商', agent: '代理商',
  third_party_testing: '第三方测试机构',
}

/** 准入状态字典缺失时的正式中文含义，键为后台存储值。 */
export const ADMISSION_STATUS_LABELS: Readonly<Record<string, string>> = {
  approved: '已批准/通过', pending: '待处理/待审批', rejected: '驳回',
  reviewing: '评审中', suspended: '已暂停', blacklist: '黑名单',
}

type LabelOption = { readonly value: string; readonly label: string }

function rawText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function resolveLabel(code: keyof ProcurementDictionaries, value: unknown,
  fallback: Readonly<Record<string, string>>, unknownLabel: string,
  dictionaries?: ProcurementDictionaries): string {
  const raw = rawText(value)
  if (raw === '') return '—'
  const dictionary = dictionaries?.[code]
  return dictionary?.[raw] ?? dictionary?.[raw.toLowerCase()]
    ?? fallback[raw] ?? fallback[raw.toLowerCase()] ?? unknownLabel
}

function selectOptions(dictionary: Readonly<Record<string, string>> | undefined,
  fallback: Readonly<Record<string, string>>): readonly LabelOption[] {
  const entries = dictionary !== undefined && Object.keys(dictionary).length > 0
    ? Object.entries(dictionary) : Object.entries(fallback)
  const options = new Map<string, string>()
  for (const [value, label] of entries) {
    if (value.trim() !== '' && typeof label === 'string' && label.trim() !== '') options.set(value, label)
  }
  return [...options].map(([value, label]) => ({ value, label }))
}

/**
 * 解析供应商类型显示标签，保留后台存储值。
 * @param value - 供应商类型原始值。
 * @param dictionaries - 已加载的采购字典。
 * @returns 中文类型标签；空值返回占位符。
 */
export function supplierTypeLabel(value: unknown, dictionaries?: ProcurementDictionaries): string {
  return resolveLabel('ss_supplier_type', value, SUPPLIER_TYPE_LABELS, '未知类型', dictionaries)
}

/**
 * 解析准入状态显示标签，保留后台存储值。
 * @param value - 准入状态原始值。
 * @param dictionaries - 已加载的采购字典。
 * @returns 中文状态标签；空值返回占位符。
 */
export function admissionStatusLabel(value: unknown, dictionaries?: ProcurementDictionaries): string {
  return resolveLabel('shaoshi_admission_status', value, ADMISSION_STATUS_LABELS, '未知状态', dictionaries)
}

/**
 * 生成供应商类型下拉选项；字典可用时以字典条目为准，否则回退已核实映射。
 * @param dictionaries - 已加载的采购字典。
 * @returns 保留原值的下拉选项列表。
 */
export function supplierTypeOptions(dictionaries?: ProcurementDictionaries): readonly LabelOption[] {
  return selectOptions(dictionaries?.ss_supplier_type, SUPPLIER_TYPE_LABELS)
}

/**
 * 生成准入状态下拉选项；字典可用时以字典条目为准，否则回退已核实映射。
 * @param dictionaries - 已加载的采购字典。
 * @returns 保留原值的下拉选项列表。
 */
export function admissionStatusOptions(dictionaries?: ProcurementDictionaries): readonly LabelOption[] {
  return selectOptions(dictionaries?.shaoshi_admission_status, ADMISSION_STATUS_LABELS)
}
