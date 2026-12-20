/** 客户端共享语言上下文：让没有插槽 locale 注入的深层组件随语言设置同步重渲染。 */
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots/client'

/** 宿主 locale 服务中阅读和绑定文案所需的最小接口。 */
export type LocaleBindings = Pick<Context['locale'], 'getSnapshot' | 'subscribe' | 'bind'>

/** 当前活动语言的翻译函数。 */
export type LocaleText = Translate

interface LocaleContextValue {
  readonly t: LocaleText
  readonly active: string
}

const LocaleContext = createContext<LocaleContextValue | undefined>(undefined)

/**
 * 订阅宿主语言变化并向子树提供翻译函数。
 * @param props - 宿主 locale 服务、文案命名空间与子节点。
 * @returns 带 locale 订阅的上下文提供者。
 */
export function LocaleScope({ locale, namespace, children }: {
  readonly locale: LocaleBindings
  readonly namespace: string
  readonly children: ReactNode
}) {
  const snapshot = useSyncExternalStore(
    listener => locale.subscribe(listener),
    () => locale.getSnapshot(),
  )
  const binding = locale.bind(namespace) as LocaleText
  return <LocaleContext.Provider value={{ t: binding, active: snapshot.active }}>{children}</LocaleContext.Provider>
}

/** 读取当前子树绑定命名空间的翻译函数。 */
export function useLocaleText(): LocaleText {
  const value = useContext(LocaleContext)
  if (value === undefined) throw new Error('useLocaleText must be used inside LocaleScope')
  return value.t
}

/** 读取当前活动语言 id。 */
export function useLocaleId(): string {
  const value = useContext(LocaleContext)
  if (value === undefined) throw new Error('useLocaleId must be used inside LocaleScope')
  return value.active
}

/**
 * 为插件创建一个稳定引用范围的语言包装组件与同步翻译函数。
 * @param locale - 宿主 locale 服务。
 * @param namespace - 已注册的文案命名空间。
 * @returns 包装组件、同步翻译函数与活动语言读取函数。
 */
export function createLocaleScope(locale: LocaleBindings, namespace: string) {
  const t = locale.bind(namespace) as LocaleText
  function Provider({ children }: { readonly children: ReactNode }) {
    return <LocaleScope locale={locale} namespace={namespace}>{children}</LocaleScope>
  }
  function active(): string {
    return locale.getSnapshot().active
  }
  return { Provider, t, active }
}
