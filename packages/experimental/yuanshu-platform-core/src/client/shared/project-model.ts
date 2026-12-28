/** 项目卡共享数据结构；字段对齐宿主 project-cards 投影契约，不依赖页面组件。 */
export interface ProjectCardData {
  readonly code: string
  readonly name: string
  readonly stage: string
  readonly status: string
  readonly priority?: string
  readonly riskLevel?: string
  readonly managerName?: string
  readonly startDate?: string
  readonly endDate?: string
  readonly budgetAmount?: number
  readonly contractAmount?: number
  readonly progressPercent?: number
  readonly budgetTotal?: number
  readonly actualTotal?: number
  readonly laborHours?: number
  readonly laborCost?: number
  readonly milestoneTotal?: number
  readonly milestoneDone?: number
  /** 逾期节点数：计划日期已过且未完成的里程碑。 */
  readonly overdueMilestones?: number
  readonly nextMilestone?: { readonly name: string; readonly planDate?: string }
}
