/**
 * 公共中心共享领域类型：加载结果、区域状态与带档位的展示字段。
 *
 * 本模块只定义类型与字面量联合，不依赖 React、网络请求或界面文案，
 * 供三个页面的数据层、视图模型层与展示层共享。
 */

/** 字段成熟度档位：A 接口就绪、B 字段待定、C 待接入。 */
export type Availability = 'ready' | 'schema-pending' | 'not-connected'

/** 单个来源的读取结果；401/403 归为 denied，其余异常归为 failure。 */
export type LoadResult<T> =
  | { readonly state: 'ready'; readonly data: T }
  | { readonly state: 'denied' }
  | { readonly state: 'failure' }

/** 客户端区域展示状态；加载中只用于可独立刷新的区域。 */
export type SectionState = 'loading' | 'ready' | 'denied' | 'failure'

/** 带档位与业务来源的展示字段；值为 undefined 时必须渲染占位符。 */
export interface FieldModel {
  readonly value: string | undefined
  readonly tier: Availability
  readonly source: string
}

/** 可独立加载的区域结果，包含初次加载中的状态。 */
export type SectionLoad<T> =
  | { readonly state: 'loading' }
  | LoadResult<T>

/** 读取结果中的区域状态（不含加载中）。 */
export type LoadedSectionState = 'ready' | 'denied' | 'failure'
