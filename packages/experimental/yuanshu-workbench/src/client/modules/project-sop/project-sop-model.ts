/** 项目管理 SOP 的静态阶段契约；只描述流程，不代表具体项目的实际状态。 */

/** 流程节点标识。 */
export type ProjectSopStage = 'requirements' | 'initiation' | 'design' | 'procurement' | 'production'
  | 'delivery' | 'acceptance' | 'closure' | 'review'

/** 单个节点对应的文案键。 */
export interface ProjectSopNode {
  readonly id: ProjectSopStage
  readonly number: string
  readonly titleKey: `prj.sop.${ProjectSopStage}.title`
  readonly roleKey: `prj.sop.${ProjectSopStage}.role`
  readonly deliverableKey: `prj.sop.${ProjectSopStage}.deliverable`
  readonly controlKey: `prj.sop.${ProjectSopStage}.control`
}

/** 标准流程顺序；复盘作为结项后的参考环节。 */
export const projectSopNodes: readonly ProjectSopNode[] = [
  { id: 'requirements', number: '01', titleKey: 'prj.sop.requirements.title', roleKey: 'prj.sop.requirements.role',
    deliverableKey: 'prj.sop.requirements.deliverable', controlKey: 'prj.sop.requirements.control' },
  { id: 'initiation', number: '02', titleKey: 'prj.sop.initiation.title', roleKey: 'prj.sop.initiation.role',
    deliverableKey: 'prj.sop.initiation.deliverable', controlKey: 'prj.sop.initiation.control' },
  { id: 'design', number: '03', titleKey: 'prj.sop.design.title', roleKey: 'prj.sop.design.role',
    deliverableKey: 'prj.sop.design.deliverable', controlKey: 'prj.sop.design.control' },
  { id: 'procurement', number: '04', titleKey: 'prj.sop.procurement.title', roleKey: 'prj.sop.procurement.role',
    deliverableKey: 'prj.sop.procurement.deliverable', controlKey: 'prj.sop.procurement.control' },
  { id: 'production', number: '05', titleKey: 'prj.sop.production.title', roleKey: 'prj.sop.production.role',
    deliverableKey: 'prj.sop.production.deliverable', controlKey: 'prj.sop.production.control' },
  { id: 'delivery', number: '06', titleKey: 'prj.sop.delivery.title', roleKey: 'prj.sop.delivery.role',
    deliverableKey: 'prj.sop.delivery.deliverable', controlKey: 'prj.sop.delivery.control' },
  { id: 'acceptance', number: '07', titleKey: 'prj.sop.acceptance.title', roleKey: 'prj.sop.acceptance.role',
    deliverableKey: 'prj.sop.acceptance.deliverable', controlKey: 'prj.sop.acceptance.control' },
  { id: 'closure', number: '08', titleKey: 'prj.sop.closure.title', roleKey: 'prj.sop.closure.role',
    deliverableKey: 'prj.sop.closure.deliverable', controlKey: 'prj.sop.closure.control' },
  { id: 'review', number: 'REF', titleKey: 'prj.sop.review.title', roleKey: 'prj.sop.review.role',
    deliverableKey: 'prj.sop.review.deliverable', controlKey: 'prj.sop.review.control' },
]
