/** 航宇插件的语言作用域工具：把宿主 locale 订阅注入到各个插槽根组件。 */
import { createElement, type ReactNode } from 'react'
import type { createLocaleScope } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** apply(ctx) 创建的语言作用域类型。 */
export type HangyuLocaleScope = ReturnType<typeof createLocaleScope>

/**
 * 用语言作用域包装插槽根组件，使组件树内任意位置都能读取响应式 t 与活动语言。
 * @param scope - apply(ctx) 创建的语言作用域。
 * @param component - 需要语言上下文的根组件。
 * @returns 透传原有属性并附加 LocaleScope 的组件。
 */
export function withLocaleScope<Props extends object>(
  scope: HangyuLocaleScope,
  component: (props: Props) => ReactNode,
): (props: Props) => ReactNode {
  function LocaleScoped(props: Props) {
    return createElement(scope.Provider, null, createElement(component, props))
  }
  return LocaleScoped
}
