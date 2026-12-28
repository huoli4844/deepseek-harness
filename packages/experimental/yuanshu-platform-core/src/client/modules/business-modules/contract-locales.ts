/** 合同列表与分页的文案，供工作台翻译层聚合。 */

/** 合同管理英文键集。 */
export const contractEn = {
  'contract.intake.title': 'New sales contract',
  'contract.intake.required': 'Enter the project code and the customer name, customer code, or customer ID. The contract starts as a draft.',
  'contract.total': 'Total contracts',
  'contract.pagination': 'Contract pagination',
  'contract.previousPage': 'Previous page',
  'contract.nextPage': 'Next page',
  'contract.pageStatus': 'Page {page} of {pages}',
  'contract.pageStatusUnknown': 'Page {page}',
} as const

/** 合同管理中文键集。 */
export const contractZh: Record<keyof typeof contractEn, string> = {
  'contract.intake.title': '新建销售合同',
  'contract.intake.required': '填写项目编码，并填写客户名称、客户编码或客户 ID。合同将保存为草稿。',
  'contract.total': '合同档案总数',
  'contract.pagination': '合同分页',
  'contract.previousPage': '上一页',
  'contract.nextPage': '下一页',
  'contract.pageStatus': '第 {page} 页，共 {pages} 页',
  'contract.pageStatusUnknown': '第 {page} 页',
}
