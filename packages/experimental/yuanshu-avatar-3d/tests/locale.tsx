/** 测试用数字人语言上下文：真实中英词典驱动 LocaleScope，支持切换语言。 */
import type { ReactNode } from 'react'
import { LocaleScope, type LocaleBindings } from '../../yuanshu-platform-core/src/client/shared/locale-context.tsx'
import { AVATAR_3D_NAMESPACE, en, zh } from '../src/client/locales.ts'

/** 测试语言标识。 */
export type TestLocaleId = 'zh' | 'en'

/** 可在测试中切换活动语言的语言绑定。 */
export interface TestLocale {
  readonly bindings: LocaleBindings
  setActive(active: TestLocaleId): void
}

/**
 * 创建可切换中英文的测试语言绑定。
 * @param initial - 初始活动语言，默认中文。
 * @returns 语言绑定与切换函数。
 */
export function createTestLocale(initial: TestLocaleId = 'zh'): TestLocale {
  let active: TestLocaleId = initial
  let revision = 0
  let snapshot = { active, locales: [], revision }
  const listeners = new Set<() => void>()
  const bindings = {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    bind: (namespace: string) => (key: string, params?: Record<string, unknown>) => {
      const dict = namespace === AVATAR_3D_NAMESPACE ? (active === 'en' ? en : zh) : undefined
      const template = dict === undefined ? key : dict[key as keyof typeof zh] ?? key
      if (params === undefined) return template
      return template.replace(/\{(\w+)\}/g, (match, name: string) =>
        name in params ? String(params[name]) : match)
    },
  } as never as LocaleBindings
  return {
    bindings,
    setActive(next) {
      active = next
      revision += 1
      snapshot = { active, locales: [], revision }
      for (const listener of listeners) listener()
    },
  }
}

const defaultLocale = createTestLocale('zh')

/**
 * 测试渲染包装：向子树提供数字人语言上下文。
 * @param props - 子节点与可选测试语言。
 * @returns 带 LocaleScope 的子树。
 */
export function Avatar3dLocale({ children, locale = defaultLocale }: {
  readonly children: ReactNode
  readonly locale?: TestLocale
}): ReactNode {
  return <LocaleScope locale={locale.bindings} namespace={AVATAR_3D_NAMESPACE}>{children}</LocaleScope>
}
