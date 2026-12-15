/** 开场建议模型；仅描述可提问内容，不依赖网络、组件或业务执行。 */
export interface Suggestion {
  readonly id: string
  readonly label: string
  readonly prompt: string
}
/** 一组建议及其展示方式。 */
export interface SuggestionGroup {
  readonly id: 'common' | 'reminders' | 'team'
  readonly title: string
  readonly note: string
  readonly items: readonly Suggestion[]
}
