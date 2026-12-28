/** 岗位工作台与业务流程标识的对应关系及说明；纯静态映射，不依赖 React 或网络。 */

/** 可使用业务流程视图的岗位角色标识。 */
export type RoleBusinessFlowRole =
  | 'procurement' | 'materials' | 'quality' | 'finance' | 'hr' | 'engineering' | 'executive'

/** 单个岗位的业务流程配置。 */
export interface RoleBusinessFlowConfig {
  /** 后台已发布流程标识；省略表示展示当前账号可访问的全部流程。 */
  readonly flowKey?: string
  /** 岗位工作台中的业务流程说明。 */
  readonly description: string
}

/** 各岗位工作台加载的业务流程与说明文案。 */
export const ROLE_BUSINESS_FLOWS: Readonly<Record<RoleBusinessFlowRole, RoleBusinessFlowConfig>> = {
  procurement: {
    flowKey: 'procurement',
    description: '采购业务链路：查看从需求提出、询比价、采购订单、到货检验到入库与付款的上下游节点和单据关系。',
  },
  materials: {
    flowKey: 'materials',
    description: '物资业务链路：查看入库、上架、库存、出库与盘点等环节的上下游节点和单据关系。',
  },
  quality: {
    flowKey: 'quality',
    description: '质量业务链路：查看报检、检验、不合格处置、异常闭环与追溯等环节的上下游节点和单据关系。',
  },
  finance: {
    flowKey: 'finance',
    description: '财务业务链路：查看合同、发票、付款申请、费用报销与项目成本等环节的上下游节点和单据关系。',
  },
  hr: {
    flowKey: 'hr',
    description: '人力业务链路：查看招聘、入职、合同、绩效、薪酬与离职等环节的上下游节点和单据关系。',
  },
  engineering: {
    flowKey: 'engineering',
    description: '研发业务链路：查看需求、设计、开发、验证与工程变更等环节的上下游节点和单据关系。',
  },
  executive: {
    description: '查看后台已发布各业务领域流程图谱，了解跨部门协作关系；可在图谱上方切换业务流程。',
  },
}
