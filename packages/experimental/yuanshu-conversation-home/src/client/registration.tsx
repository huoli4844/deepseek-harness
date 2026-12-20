/** 新对话插件客户端；注册原生建议插槽，不改宿主布局、自动发送或读取其他人会话。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import { createLocaleScope, isHangyuTenant, useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { Suggestions } from './Suggestions.tsx'
import { en, zh } from './locales.ts'
import { readSuggestions } from './source.ts'
import { showSuggestions } from './viewmodel.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 新对话建议分组标题、按钮标签与提问内容文案。 */
    'yuanshu.conversationHome': keyof typeof en
  }
}

/** 原生会话、插槽与文案是本插件运行依赖。 */
export const inject = ['slots', 'sessions', 'locale']

type HomeProps = PropsRuntime<'conversation.hero.suggestions'> & { readonly onSelect: (prompt: string) => void }

function Home(props: HomeProps) {
  const t = useLocaleText()
  if (!showSuggestions(props)) return null
  return <Suggestions groups={readSuggestions(t)} onSelect={props.onSelect} />
}

/** 在航宇空白主对话中装配建议，卸载时释放注册。 */
export function apply(ctx: Context): void {
  if (!isHangyuTenant()) return
  ctx.effect(() => ctx.locale.register('yuanshu.conversationHome', { en, zh }), 'yuanshu-conversation-home: locale')
  const { Provider } = createLocaleScope(ctx.locale, 'yuanshu.conversationHome')
  function ScopedHome(props: HomeProps) {
    return <Provider><Home {...props} /></Provider>
  }
  ctx.effect(() => ctx.slots.inject('conversation.hero.suggestions', () => ctx.slots.register({
    name: 'conversation.hero.suggestions', id: 'yuanshu-conversation-home',
    inject: (sessionId: SessionId) => ({ onSelect: (prompt: string) => {
      const scope = ctx.sessions.scope(sessionId)
      const binding = ctx.sessions.binding(sessionId)
      const conversation = scope?.get('conversation')
      if (!scope || !binding || !conversation) return
      const result = conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'keep' })
      if (result === 'applied') conversation.input.for(scope).focus()
    } }),
  }, ScopedHome)), 'yuanshu-conversation-home: suggestions')
}
