/** 业务流程静态模板：节点结构与文案键，不依赖 React 与网络；采购、质量、行政、物资、财务、研发、供应商与人力资源模板共用。 */
import type { WorkbenchKey } from '../../core/locales/locales.ts'

/** 静态模板可使用现有文案键或仅面向元枢工作台的中文正文。 */
export type ChainText = WorkbenchKey | { readonly zh: string }

/** 节点图标的呈现键，组件层映射到具体图标组件。 */
export type ChainIcon =
  | 'inquiry' | 'compare' | 'order' | 'arrival' | 'inspection' | 'stock' | 'ledger' | 'inbound'
  | 'plan' | 'process' | 'nonconform' | 'qarchive' | 'car' | 'report'

/** 单个流程节点卡片：序号、图标与三段文案键。 */
export interface ChainNode {
  /** 两位序号，用于卡片左上角与排序。 */
  readonly step: string
  readonly icon: ChainIcon
  readonly title: ChainText
  /** 卡片蓝色小字：单据类型名（静态模板不含计数）。 */
  readonly doc: ChainText
  readonly description: ChainText
}

/** 模板中的一行链路：首行为主链路，后续行带分组标题；条件分支行用橙色主题。 */
export interface FlowRow {
  /** 行标题文案键；缺省表示主链路首行。 */
  readonly label?: ChainText
  readonly description?: string
  readonly relationships?: readonly string[]
  readonly nodes: readonly ChainNode[]
  /** 条件分支行：卡片带橙色主题标记。 */
  readonly branch?: boolean
}

/** 一张业务流程模板：标题、副标题与若干行链路节点。 */
export interface FlowTemplate {
  readonly title: WorkbenchKey
  readonly subtitle: ChainText
  readonly rows: readonly FlowRow[]
}

export { PROCUREMENT_TEMPLATE } from './procurement-flow.ts'

export { QUALITY_TEMPLATE } from './quality-flow.ts'

export { MATERIALS_TEMPLATE } from './materials-flow.ts'

/** 员工全生命周期链路：从招聘入职到月度绩效与薪酬的建议顺序（截图截断，按可见 18 节点构建）。 */
export const HR_TEMPLATE: FlowTemplate = {
  title: 'hrChain.title',
  subtitle: 'hrChain.subtitle',
  rows: [
    {
      nodes: [
        { step: '01', icon: 'inquiry', title: 'hrChain.node.candidate.title', doc: 'hrChain.node.candidate.doc', description: 'hrChain.node.candidate.description' },
        { step: '02', icon: 'report', title: 'hrChain.node.hire.title', doc: 'hrChain.node.hire.doc', description: 'hrChain.node.hire.description' },
        { step: '03', icon: 'plan', title: 'hrChain.node.onboarding.title', doc: 'hrChain.node.onboarding.doc', description: 'hrChain.node.onboarding.description' },
        { step: '04', icon: 'ledger', title: 'hrChain.node.lifecycle.title', doc: 'hrChain.node.lifecycle.doc', description: 'hrChain.node.lifecycle.description' },
        { step: '05', icon: 'order', title: 'hrChain.node.contract.title', doc: 'hrChain.node.contract.doc', description: 'hrChain.node.contract.description' },
        { step: '06', icon: 'inspection', title: 'hrChain.node.probation.title', doc: 'hrChain.node.probation.doc', description: 'hrChain.node.probation.description' },
      ],
    },
    {
      label: 'hrChain.row.prep',
      nodes: [
        { step: '01', icon: 'plan', title: 'hrChain.node.cycle.title', doc: 'hrChain.node.cycle.doc', description: 'hrChain.node.cycle.description' },
        { step: '02', icon: 'report', title: 'hrChain.node.target.title', doc: 'hrChain.node.target.doc', description: 'hrChain.node.target.description' },
        { step: '03', icon: 'process', title: 'hrChain.node.scoreTask.title', doc: 'hrChain.node.scoreTask.doc', description: 'hrChain.node.scoreTask.description' },
      ],
    },
    {
      label: 'hrChain.row.scoring',
      nodes: [
        { step: '01', icon: 'car', title: 'hrChain.node.scoring.title', doc: 'hrChain.node.scoring.doc', description: 'hrChain.node.scoring.description' },
        { step: '02', icon: 'compare', title: 'hrChain.node.dimension.title', doc: 'hrChain.node.dimension.doc', description: 'hrChain.node.dimension.description' },
        { step: '03', icon: 'stock', title: 'hrChain.node.result.title', doc: 'hrChain.node.result.doc', description: 'hrChain.node.result.description' },
      ],
    },
    {
      label: 'hrChain.row.improve',
      nodes: [
        { step: '01', icon: 'report', title: 'hrChain.node.improvePlan.title', doc: 'hrChain.node.improvePlan.doc', description: 'hrChain.node.improvePlan.description' },
        { step: '02', icon: 'plan', title: 'hrChain.node.improveTask.title', doc: 'hrChain.node.improveTask.doc', description: 'hrChain.node.improveTask.description' },
        { step: '03', icon: 'car', title: 'hrChain.node.clawback.title', doc: 'hrChain.node.clawback.doc', description: 'hrChain.node.clawback.description' },
      ],
    },
    {
      label: 'hrChain.row.payroll',
      nodes: [
        { step: '01', icon: 'ledger', title: 'hrChain.node.payrollBatch.title', doc: 'hrChain.node.payrollBatch.doc', description: 'hrChain.node.payrollBatch.description' },
        { step: '02', icon: 'process', title: 'hrChain.node.payrollDetail.title', doc: 'hrChain.node.payrollDetail.doc', description: 'hrChain.node.payrollDetail.description' },
        { step: '03', icon: 'order', title: 'hrChain.node.salaryItem.title', doc: 'hrChain.node.salaryItem.doc', description: 'hrChain.node.salaryItem.description' },
      ],
    },
  ],
}

/** 供应商与主数据管理链路：从供应商建档准入到基础档案与计量质量基础的建议顺序。 */
export const SUPPLIER_TEMPLATE: FlowTemplate = {
  title: 'supplierChain.title',
  subtitle: 'supplierChain.subtitle',
  rows: [
    {
      nodes: [
        { step: '01', icon: 'ledger', title: 'supplierChain.node.archive.title', doc: 'supplierChain.node.archive.doc', description: 'supplierChain.node.archive.description' },
        { step: '02', icon: 'inspection', title: 'supplierChain.node.admission.title', doc: 'supplierChain.node.admission.doc', description: 'supplierChain.node.admission.description' },
        { step: '03', icon: 'stock', title: 'supplierChain.node.supplyItems.title', doc: 'supplierChain.node.supplyItems.doc', description: 'supplierChain.node.supplyItems.description' },
        { step: '04', icon: 'compare', title: 'supplierChain.node.performance.title', doc: 'supplierChain.node.performance.doc', description: 'supplierChain.node.performance.description' },
      ],
    },
    {
      label: 'supplierChain.row.master',
      nodes: [
        { step: '01', icon: 'inquiry', title: 'supplierChain.node.customer.title', doc: 'supplierChain.node.customer.doc', description: 'supplierChain.node.customer.description' },
        { step: '02', icon: 'plan', title: 'supplierChain.node.material.title', doc: 'supplierChain.node.material.doc', description: 'supplierChain.node.material.description' },
      ],
    },
    {
      label: 'supplierChain.row.metrology',
      nodes: [
        { step: '01', icon: 'order', title: 'supplierChain.node.unit.title', doc: 'supplierChain.node.unit.doc', description: 'supplierChain.node.unit.description' },
        { step: '02', icon: 'car', title: 'supplierChain.node.conversion.title', doc: 'supplierChain.node.conversion.doc', description: 'supplierChain.node.conversion.description' },
        { step: '03', icon: 'nonconform', title: 'supplierChain.node.defectCode.title', doc: 'supplierChain.node.defectCode.doc', description: 'supplierChain.node.defectCode.description' },
      ],
    },
  ],
}

export { DEV_TEMPLATE } from './development-flow.ts'

export { FINANCE_TEMPLATE } from './finance-flow.ts'

export { ADMIN_TEMPLATE } from './admin-flow.ts'
