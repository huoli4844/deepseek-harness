/** 人力中心单据资源模型：按 HRBP 生命周期分组，定义通用单据查询与表单契约类型。 */

/** 人力中心一级页签标识。 */
export type HrTabId = 'home' | 'organization' | 'recruit' | 'employee' | 'performance' | 'payroll' | 'exit' | 'projects'

/** 一个可查询的人力资源工作台单据资源。 */
export interface HrResourceRef {
  /** 接口路径中的资源标识，与 /hr/{resource} 一致。 */
  readonly id: string
  /** 界面展示的中文名称。 */
  readonly label: string
}

/** 单据台账资源分组：资源较多时先按业务分组再选择具体单据类型。 */
export interface HrResourceSubgroup {
  readonly id: string
  readonly label: string
  readonly resources: readonly string[]
  /** 该分组的一级主单据；缺省展示全部资源，其余进入「更多单据」。 */
  readonly primary?: readonly string[]
}

/** 一个业务分组的单据资源集合。 */
export interface HrResourceGroup {
  /** 分组对应的页签。 */
  readonly tab: Exclude<HrTabId, 'home' | 'projects'>
  /** 页签标题。 */
  readonly label: string
  /** 分组说明。 */
  readonly description: string
  /** 默认打开的单据资源。 */
  readonly defaultResource: string
  /** 该分组可切换的全部单据资源。 */
  readonly resources: readonly HrResourceRef[]
  /** 台账一级页签只展示主单据；缺省时展示全部资源，其余资源进入「更多单据」。 */
  readonly primary?: readonly string[]
  /** 资源较多时的分组导航；不设置时直接展示全部资源页签。 */
  readonly subgroups?: readonly HrResourceSubgroup[]
}

/** 首页待办风险的定义，目标资源与后台单据标识一致。 */
export interface HrRiskDefinition {
  readonly key: string
  /** 来自员工生命周期概览的指标名称。 */
  readonly metricLabel: string
  readonly title: string
  readonly unit: string
  readonly hint: string
  readonly tab: HrTabId
  readonly resource: string
}

/** 交给展示层的待办风险条目。 */
export interface HrRiskItem {
  readonly key: string
  readonly title: string
  readonly fact: string
  readonly hint: string
  readonly tone: 'warn' | 'neutral'
  readonly tab: HrTabId
  readonly resource: string
}

/** 流程总览的一个阶段及其单据资源。 */
export interface HrPipelineStageDefinition {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly resources: readonly string[]
}

/** 首页单据快捷入口的定义。 */
export interface HrRecordShortcutDefinition {
  readonly resource: string
  readonly label: string
  readonly tab: HrTabId
}

/** 字段下拉选项；关联字段附带选择后可回填到其他字段的 facts。 */
export interface HrFieldOption {
  readonly value: string
  readonly label: string
  readonly facts?: Readonly<Record<string, unknown>>
}

/** 单个字段的中文标题、类型与字典枚举含义。 */
export interface HrFieldDef {
  readonly name: string
  readonly title: string
  readonly type: string | undefined
  readonly widget: string | undefined
  /** 字段枚举原值到中文含义的映射，来源于后台字典表。 */
  readonly enumLabels: Readonly<Record<string, string>>
  readonly required?: boolean
  readonly format?: string
  readonly options?: readonly HrFieldOption[]
  /** 关联字段关联的后台域标识；存在时通过 options 接口加载候选。 */
  readonly reference?: string
  readonly referenceParent?: string
  /** 选择关联项后由后台提示自动回填的字段名。 */
  readonly referenceBackfill?: readonly string[]
  /** 关联值是否为业务编码而非数字主键。 */
  readonly referenceText?: boolean
  /** 是否在后台 schema.fields 可写清单内；缺省表示契约未声明可写清单。 */
  readonly writable?: boolean
  readonly min?: number
  readonly max?: number
  readonly maxLength?: number
  readonly description?: string
}

/** 状态枚举的原值与中文含义。 */
export interface HrStatusOption {
  readonly value: string
  readonly label: string
}

/** 单个资源的表单契约；只保留卡片展示所需的字段。 */
export interface HrResourceSchema {
  /** 资源标识；由 schema 映射解析时写入，手工构造的测试契约可缺省。 */
  readonly resource?: string
  readonly title: string
  readonly description: string
  readonly statusField: string | undefined
  /** 新建时的默认状态。 */
  readonly defaultStatus?: string
  readonly states: readonly string[]
  readonly statusLabels: Readonly<Record<string, string>>
  /** 状态流转规则：首项为初始状态，其余形如 FROM>TO。 */
  readonly transitions?: readonly string[]
  readonly fields: readonly HrFieldDef[]
}

/** 卡片中的一项字段值与中文标题。 */
export interface HrCardField {
  readonly label: string
  readonly value: string
}

/** 一张人力单据摘要卡片；完整字段进入详情与助手，列表只展示人员、部门与岗位摘要。 */
export interface HrRecordCard {
  readonly key: string | number
  readonly heading: string
  readonly statusLabel: string | undefined
  readonly fields: readonly HrCardField[]
  /** 左侧列表摘要：只保留人员、部门与岗位相关字段，避免与右侧详情重复。 */
  readonly listFields: readonly HrCardField[]
}

/** 通用单据卡片列表的展示模型。 */
export interface HrResourceCardsModel {
  readonly cards: readonly HrRecordCard[]
  readonly statusOptions: readonly HrStatusOption[]
}

/** 一行人力单据记录；字段按后台契约动态变化。 */
export type HrRecordRow = Readonly<Record<string, unknown>>

/** 一页人力单据记录与后台返回的总数。 */
export interface HrRecordPage {
  readonly items: readonly HrRecordRow[]
  readonly total: number | undefined
}

/** 列表查询条件。 */
export interface HrRecordQuery {
  readonly page: number
  readonly pageSize: number
  readonly status: string
  readonly keyword: string
}

/** 单据列表加载状态。 */
export type HrLoadState = 'loading' | 'ready' | 'denied' | 'failure'

/** 业务域运行总览中单个资源数据块的加载状态。 */
export type HrOverviewPart =
  | { readonly state: 'loading' }
  | { readonly state: 'ready'; readonly rows: readonly HrRecordRow[] }
  | { readonly state: 'denied' | 'failure' }

/** 按员工生命周期组织的人力资源工作台单据资源。 */
export const HR_RESOURCE_GROUPS: readonly HrResourceGroup[] = [
  {
    tab: 'organization', label: '组织与编制', defaultResource: 'salary-bands',
    description: '组织架构、部门岗位、职级带宽与组织编制',
    primary: ['salary-bands'],
    resources: [{ id: 'salary-bands', label: '岗位薪酬带宽' }],
  },
  {
    tab: 'recruit', label: '招聘与配置', defaultResource: 'candidates',
    description: '招聘需求、候选人、面试与录用衔接',
    primary: ['onboarding-requests', 'candidates', 'applications', 'interviews', 'offers'],
    resources: [
      { id: 'candidates', label: '候选人' }, { id: 'applications', label: '岗位应聘记录' },
      { id: 'interviews', label: '面试安排' }, { id: 'offers', label: '录用单' },
      { id: 'onboarding-requests', label: '入职需求' }, { id: 'recruitment-stages', label: '岗位招聘阶段' },
      { id: 'candidate-categories', label: '候选人标签与人才库' }, { id: 'candidate-category-members', label: '候选人分类归属' },
      { id: 'candidate-communications', label: '候选人沟通' }, { id: 'candidate-privacy-requests', label: '候选人隐私请求' },
      { id: 'candidate-exports', label: '候选人导出申请' },
    ],
  },
  {
    tab: 'employee', label: '员工全生命周期', defaultResource: 'members',
    description: '员工档案、入职办理、试用转正、劳动合同与员工异动',
    primary: ['members', 'contracts', 'probation-reviews', 'employee-changes'],
    resources: [
      { id: 'members', label: '员工主档' }, { id: 'lifecycle', label: '员工生命周期' },
      { id: 'assignments', label: '任职记录' }, { id: 'onboarding-tasks', label: '入职任务' },
      { id: 'onboarding-templates', label: '入职任务模板' },
      { id: 'onboarding-verifications', label: '入职材料核验' }, { id: 'onboarding-responsibilities', label: '岗位职责明细' },
      { id: 'onboarding-goals', label: '入职试用目标' }, { id: 'onboarding-handovers', label: '入职交接事项' },
      { id: 'medical-checks', label: '录用体检' }, { id: 'background-checks', label: '背景调查' },
      { id: 'background-report-access', label: '背调报告调阅申请' }, { id: 'contracts', label: '劳动合同' },
      { id: 'probation-reviews', label: '试用评估' }, { id: 'probation-goal-scores', label: '试用目标评分' },
      { id: 'employee-changes', label: '员工变动' },
    ],
  },
  {
    tab: 'performance', label: '绩效与培养', defaultResource: 'performance-results',
    description: '绩效、目标、评分、改进、补救、培训与继任',
    resources: [
      { id: 'performance-results', label: '绩效结果' }, { id: 'performance-appeals', label: '绩效申诉' },
      { id: 'performance-cycles', label: '绩效周期' }, { id: 'performance-goals', label: '月度目标' },
      { id: 'performance-rubrics', label: '中心绩效评分表' }, { id: 'performance-rubric-items', label: '评分表维度' },
      { id: 'performance-assignments', label: '评分任务' }, { id: 'performance-scores', label: '绩效评分' },
      { id: 'performance-score-dimensions', label: '评分维度' }, { id: 'improvement-plans', label: '改进计划' },
      { id: 'improvement-tasks', label: '改进任务' }, { id: 'performance-recoveries', label: '补救与补发' },
      { id: 'training-courses', label: '课程' }, { id: 'training-assignments', label: '培训指派' },
      { id: 'training-records', label: '培训记录' }, { id: 'succession-plans', label: '关键岗位继任计划' },
      { id: 'annual-plans', label: '员工年度目标计划' }, { id: 'annual-plan-items', label: '员工年度目标明细' },
    ],
    subgroups: [
      {
        id: 'goal-scoring', label: '目标与评分',
        resources: ['performance-goals', 'performance-rubrics', 'performance-rubric-items',
          'performance-assignments', 'performance-scores', 'performance-score-dimensions', 'performance-cycles'],
        primary: ['performance-goals', 'performance-scores', 'performance-cycles'],
      },
      { id: 'result-appeal', label: '结果与申诉', resources: ['performance-results', 'performance-appeals'] },
      {
        id: 'improvement-recovery', label: '改进与补救',
        resources: ['improvement-plans', 'improvement-tasks', 'performance-recoveries'],
        primary: ['improvement-plans', 'performance-recoveries'],
      },
      {
        id: 'development-succession', label: '培养与继任',
        resources: ['training-courses', 'training-assignments', 'training-records', 'succession-plans',
          'annual-plans', 'annual-plan-items'],
        primary: ['training-courses', 'training-records', 'succession-plans'],
      },
    ],
  },
  {
    tab: 'payroll', label: '薪酬核算', defaultResource: 'payroll-runs',
    description: '工资批次、员工明细、工价与差异处理，按权限展示',
    primary: ['payroll-runs', 'payroll-items', 'payroll-variance-tasks'],
    resources: [
      { id: 'payroll-runs', label: '工资批次' }, { id: 'payroll-items', label: '员工工资明细' },
      { id: 'payroll-rates', label: '工序工价' }, { id: 'payroll-rate-tiers', label: '工价阶梯' },
      { id: 'payroll-production-sources', label: '生产工资来源' }, { id: 'payroll-components', label: '工资科目' },
      { id: 'payroll-variance-tasks', label: '工资差异处理' },
    ],
  },
  {
    tab: 'exit', label: '离职与交接', defaultResource: 'offboardings',
    description: '离职办理、交接任务与离职后跟踪',
    primary: ['offboardings', 'offboarding-tasks'],
    resources: [
      { id: 'offboardings', label: '离职单' }, { id: 'offboarding-tasks', label: '离职交接' },
      { id: 'post-employment', label: '离职后跟踪' },
    ],
  },
]

/** 首页待办风险的指标映射；数值来自生命周期概览，不自行推算。 */
export const HR_RISK_DEFINITIONS: readonly HrRiskDefinition[] = [
  { key: 'probation-overdue', metricLabel: '试用期评估逾期', title: '试用期评估逾期', unit: '人', hint: '安排评估责任人补齐结论，核实转正计划。', tab: 'employee', resource: 'probation-reviews' },
  { key: 'contract-due', metricLabel: '合同 60 天内到期', title: '合同 60 天内到期', unit: '份', hint: '核对续签意向与关键岗位替补，提前安排处理；已过期未续签合同也计入本项。', tab: 'employee', resource: 'contracts' },
  { key: 'probation-due', metricLabel: '本月待转正', title: '本月待转正', unit: '人', hint: '核对试用目标完成情况并安排评估。', tab: 'employee', resource: 'probation-reviews' },
  { key: 'changes-month', metricLabel: '本月异动', title: '本月异动', unit: '人', hint: '核对异动审批与生效日期。', tab: 'employee', resource: 'employee-changes' },
  { key: 'departures-month', metricLabel: '本月离职', title: '本月离职', unit: '人', hint: '跟进离职交接与离职后事项。', tab: 'exit', resource: 'offboardings' },
]

/** 首页单据快捷入口，对应现有八类单据总数的读取。 */
export const HR_RECORD_SHORTCUTS: readonly HrRecordShortcutDefinition[] = [
  { resource: 'candidates', label: '候选人', tab: 'recruit' },
  { resource: 'offers', label: '录用单', tab: 'recruit' },
  { resource: 'onboarding-tasks', label: '入职任务', tab: 'employee' },
  { resource: 'contracts', label: '劳动合同', tab: 'employee' },
  { resource: 'performance-results', label: '绩效结果', tab: 'performance' },
  { resource: 'training-records', label: '培训记录', tab: 'performance' },
  { resource: 'payroll-runs', label: '工资批次', tab: 'payroll' },
  { resource: 'offboardings', label: '离职单', tab: 'exit' },
]

/** 员工生命周期流程总览的阶段划分，与八类单据总数对应。 */
export const HR_PIPELINE_STAGES: readonly HrPipelineStageDefinition[] = [
  { id: 'recruit', label: '招聘', description: '候选人至录用', resources: ['candidates', 'offers'] },
  { id: 'onboard', label: '入职', description: '入职任务办理', resources: ['onboarding-tasks'] },
  { id: 'employee', label: '在职', description: '劳动合同管理', resources: ['contracts'] },
  { id: 'performance', label: '绩效', description: '绩效结果', resources: ['performance-results'] },
  { id: 'training', label: '培养', description: '培训记录', resources: ['training-records'] },
  { id: 'payroll', label: '薪酬', description: '工资批次', resources: ['payroll-runs'] },
  { id: 'exit', label: '离职', description: '离职单', resources: ['offboardings'] },
]
