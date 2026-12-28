/** 项目登记表单的本地化文案。 */
export const projectIntakeEn = {
  'project.intake.title': 'New project',
  'project.intake.required': 'Enter a project code and name. Project type and priority are optional.',
  'project.intake.description': 'Description',
} as const

/** 中文选项与业务字段备注一致。 */
export const projectIntakeZh: Record<keyof typeof projectIntakeEn, string> = {
  'project.intake.title': '新建项目',
  'project.intake.required': '项目编码和项目名称必填，项目类型和优先级可选。',
  'project.intake.description': '项目描述',
}
