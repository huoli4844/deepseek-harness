/** 客户资源页面文案，按客户领域独立维护中英文键。 */
export const customerResourcesEn = {
  'customer.title': 'Customer resources',
  'customer.level.invalid': 'Select a valid customer level.',
  'customer.required': 'Customer code and name are required.',
  'customer.total': 'Total customers',
  'customer.pagination': 'Customer records pagination',
  'customer.previousPage': 'Previous page',
  'customer.nextPage': 'Next page',
  'customer.pageStatus': 'Page {page} of {pages}',
  'customer.pageStatusUnknown': 'Page {page}',
} as const

export const customerResourcesZh: Record<keyof typeof customerResourcesEn, string> = {
  'customer.title': '客户资源',
  'customer.level.invalid': '请选择有效的客户等级。',
  'customer.required': '客户编码和客户名称不能为空。',
  'customer.total': '客户档案总数',
  'customer.pagination': '客户档案分页',
  'customer.previousPage': '上一页',
  'customer.nextPage': '下一页',
  'customer.pageStatus': '第 {page} 页，共 {pages} 页',
  'customer.pageStatusUnknown': '第 {page} 页',
}
