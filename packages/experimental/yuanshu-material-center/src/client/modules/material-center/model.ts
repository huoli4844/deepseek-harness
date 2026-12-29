/** 物资中心领域模型：描述授权集合、统计与下钻，不依赖 React、网络或界面文案。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 由云端 Swagger 核实的独立查询集合；采购申请不当作领料出库。 */
export const MATERIAL_RESOURCES = ['materials', 'material-categories', 'inventory', 'arrivals', 'stock-checks'] as const
/** 物资中心读取的业务资源标识。 */
export type MaterialResource = typeof MATERIAL_RESOURCES[number]
/** 物资统计期间：本年度截至本月或近六个自然月。 */
export type MaterialPeriod = 'year' | 'six-months'
/** 单个物资来源的读取状态；失败与权限受限不冒充空集合。 */
export type MaterialRead = { readonly state: 'ready'; readonly rows: readonly BusinessRecord[] }
  | { readonly state: 'loading' | 'failure' | 'denied' }
/** 物资中心完整快照，可附带当前员工身份与权限。 */
export type MaterialSnapshot = Readonly<Record<MaterialResource, MaterialRead>> & { readonly identity?: PersonalAccess }
/** 到货单与盘点单的办理阶段，用于台账快捷筛选与空态提示。 */
export type MaterialStage = 'pending' | 'done'
/** 物资指标状态，包含字段缺失与统计口径暂未提供的情况。 */
export type MaterialState = 'loading' | 'ready' | 'failure' | 'denied' | 'missing' | 'unsupported'
/** 物资看板指标标识。 */
export type MaterialMetricId = 'archives' | 'stockMaterials' | 'stockEntries' | 'warehouses' | 'arrivals' | 'stockChecks'
  | 'arrivalTrend' | 'arrivalUnits' | 'types' | 'levels' | 'categories' | 'warehouseEntries' | 'stockUnits' | 'checkStates'
  | 'lowStock' | 'negativeStock' | 'uncategorized' | 'missingUnits' | 'missingSafetyStock' | 'overdueChecks'
  | 'inventoryValue' | 'turnover' | 'outbound'
/** 每条明细带来源，防止跨表相同主键错误去重。 */
export interface MaterialDetail { readonly resource: MaterialResource; readonly record: BusinessRecord }
/** 图表节点保留构成明细，数量的不同单位不相加。 */
export interface MaterialPoint {
  readonly label: string
  readonly value: number
  readonly records: readonly MaterialDetail[]
}
/** 视图模型已确定统计档位；展示层不推断业务含义。 */
export interface MaterialMetric {
  readonly id: MaterialMetricId
  readonly state: MaterialState
  readonly value?: number
  readonly points: readonly MaterialPoint[]
  readonly records: readonly MaterialDetail[]
  readonly kind: 'count' | 'line' | 'donut' | 'bar' | 'units'
}
/** 物资看板的三个信息层级。 */
export interface MaterialBoard {
  readonly kpis: readonly MaterialMetric[]
  readonly charts: readonly MaterialMetric[]
  readonly attention: readonly MaterialMetric[]
}
