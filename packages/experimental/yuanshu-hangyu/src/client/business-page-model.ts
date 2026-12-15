/** 定义航宇业务页面领域类型，不处理接口、组件或页面状态。 */

/** 航宇侧栏业务页面标识。 */
export type BusinessDomain = 'delivery' | 'capacity' | 'quality' | 'equipment' | 'energy' | 'safety'

/** 业务入口展示所需的领域标识。 */
export interface BusinessPageContent {
  readonly domain: BusinessDomain
  /** 是否在该业务页的右侧关注栏提供真实会话入口。 */
  readonly assistant?: boolean
}

