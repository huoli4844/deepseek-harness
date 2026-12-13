/** 对话开场问题的领域模型；只描述问题分组，不依赖界面、网络或宿主服务。 */

/** 一个可放入对话输入框的场景问题。 */
export interface ConversationStarter {
  readonly id: string
  readonly label: string
  readonly prompt: string
  readonly presentation: 'card' | 'chip'
}

/** 一组开场问题及其面向用户的分组标题。 */
export interface ConversationStarterGroup {
  readonly id: string
  readonly title: string
  readonly starters: readonly ConversationStarter[]
}

/** 提供开场内容的数据源契约，后续可由静态数据替换为服务端投影。 */
export interface ConversationStarterSource {
  /** @returns 当前可展示的开场问题分组。 */
  read(): readonly ConversationStarterGroup[]
}
