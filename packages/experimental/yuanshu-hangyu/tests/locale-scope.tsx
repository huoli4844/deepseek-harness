/** 测试用语言作用域：用真实航宇词典驱动 LocaleScope，验证默认中文与英文渲染。 */
import type { ReactNode } from 'react'
import type { LocaleSnapshot } from '@deepseek-ai/dsh-client-locale/client'
import { LocaleScope, type LocaleBindings } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { hangyuTranslate } from '../src/client/locales.ts'

/** 以固定活动语言渲染子树；默认中文与线上首次进入的默认语言一致。 */
export function TestLocaleScope({ children, active = 'zh' }: {
  readonly children: ReactNode
  readonly active?: string
}) {
  const snapshot: LocaleSnapshot = { active, locales: [], revision: 0 }
  const locale: LocaleBindings = {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    bind: () => (key: string, params?: Record<string, unknown>) => hangyuTranslate(active, key, params),
  }
  return <LocaleScope locale={locale} namespace="yuanshu.hangyu">{children}</LocaleScope>
}
