/** 设备台账列表、表单和分页的文案，供工作台翻译层聚合。 */

/** 设备台账英文键集。 */
export const equipmentEn = {
  'equipment.intake.hr.title': 'New onboarding task',
  'equipment.intake.hr.required': 'Task number and task type are required.',
  'equipment.intake.confirm': 'OK',
  'equipment.intake.pending': 'Checking or saving…',
  'equipment.intake.required': 'Equipment code and name are required. Other fields are optional.',
  'equipment.intake.default': 'Use default',
  'equipment.intake.invalid': 'Row {line}: complete or correct {fields}.',
  'equipment.save': 'Save',
  'equipment.cancel': 'Cancel',
  'equipment.invalid': 'Provide a code and name, and enter a valid maintenance interval.',
  'equipment.total': 'Total equipment records',
  'equipment.pagination': 'Equipment pagination',
  'equipment.previousPage': 'Previous page',
  'equipment.nextPage': 'Next page',
  'equipment.pageStatus': 'Page {page} of {pages}',
  'equipment.pageStatusUnknown': 'Page {page}',
} as const

/** 与设备台账英文文案保持一致的中文键集。 */
export const equipmentZh: Record<keyof typeof equipmentEn, string> = {
  'equipment.intake.hr.title': '新建入职任务',
  'equipment.intake.hr.required': '任务编号和任务类型必填。',
  'equipment.intake.confirm': '确认',
  'equipment.intake.pending': '正在校验或保存…',
  'equipment.intake.required': '设备编码和名称必填，其余字段选填。',
  'equipment.intake.default': '使用默认值',
  'equipment.intake.invalid': '第 {line} 行：请补全或修正 {fields}。',
  'equipment.save': '保存',
  'equipment.cancel': '取消',
  'equipment.invalid': '请填写设备编码和名称，并检查保养间隔为非负整数',
  'equipment.total': '设备档案总数',
  'equipment.pagination': '设备分页',
  'equipment.previousPage': '上一页',
  'equipment.nextPage': '下一页',
  'equipment.pageStatus': '第 {page} 页，共 {pages} 页',
  'equipment.pageStatusUnknown': '第 {page} 页',
}
